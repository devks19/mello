import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import {
    fetchHomeFeed,
    fetchSimilarTracks,
    fetchUserTaste,
    postListeningEvent,
    postRecommendationClick,
    saveOnboardingGenres,
    toggleTrackLikeRequest,
    toggleTrackSaveRequest,
} from '../lib/recommendationApi';
import type { Track } from '../types/music';
import type { RecommendedTrackItem, TasteProfile } from '../types/recommendations';
import { useAuth } from './useAuth';
import { useChunkedPlayer } from './useChunkedPlayer';

interface PlaybackSessionState {
    track: Track;
    sessionId: string;
    startedAtIso: string;
    listenedSeconds: number;
    sentInitialPlay: boolean;
    sentComplete: boolean;
}

interface RecommendationContextValue {
    feedTracks: RecommendedTrackItem[];
    feedNextCursor: string;
    feedHasMore: boolean;
    feedLoading: boolean;
    feedLoadingMore: boolean;
    feedError: string | null;
    loadMoreFeed: () => Promise<void>;
    refreshRecommendations: () => Promise<void>;

    taste: TasteProfile | null;
    tasteLoading: boolean;
    updateOnboarding: (genres: string[]) => Promise<void>;

    likedUuids: Set<string>;
    savedUuids: Set<string>;
    toggleLike: (track: Track) => Promise<void>;
    toggleSave: (track: Track) => Promise<void>;

    recordClick: (trackUuid: string, source?: string) => void;
}

const FEED_PAGE_SIZE = 6;

const RecommendationContext = createContext<RecommendationContextValue | null>(null);

function newSessionId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `sess-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function RecommendationProvider({ children }: { children: ReactNode }) {
    const { isAuthenticated, user, can, canAny } = useAuth();
    const canViewLibrary = can('library.view');
    const canStream = can('tracks.stream');
    const isNormalListener = isAuthenticated && !canAny('admin.access', 'stream_lab.view');
    const { currentTrack, isPlaying, updateQueue } = useChunkedPlayer();

    const [feedTracks, setFeedTracks] = useState<RecommendedTrackItem[]>([]);
    const [feedNextCursor, setFeedNextCursor] = useState('');
    const [feedHasMore, setFeedHasMore] = useState(false);
    const [feedLoading, setFeedLoading] = useState(false);
    const [feedLoadingMore, setFeedLoadingMore] = useState(false);
    const [feedError, setFeedError] = useState<string | null>(null);

    const [taste, setTaste] = useState<TasteProfile | null>(null);
    const [tasteLoading, setTasteLoading] = useState(false);
    const [likedUuids, setLikedUuids] = useState<Set<string>>(() => new Set());
    const [savedUuids, setSavedUuids] = useState<Set<string>>(() => new Set());

    const sessionRef = useRef<PlaybackSessionState | null>(null);
    const feedTracksRef = useRef<RecommendedTrackItem[]>([]);
    feedTracksRef.current = feedTracks;
    const authRef = useRef({ isAuthenticated, canStream });
    authRef.current = { isAuthenticated, canStream };

    const loadTaste = useCallback(async () => {
        if (!isAuthenticated) {
            setTaste(null);
            setLikedUuids(new Set());
            setSavedUuids(new Set());
            return;
        }
        setTasteLoading(true);
        try {
            const profile = await fetchUserTaste();
            setTaste(profile);
            setLikedUuids(new Set(profile.liked_track_uuids ?? []));
            setSavedUuids(new Set(profile.saved_track_uuids ?? []));
        } catch {
            // Leave prior state intact if offline or unauthenticated.
        } finally {
            setTasteLoading(false);
        }
    }, [isAuthenticated]);

    const loadInitialFeed = useCallback(async () => {
        if (!isAuthenticated || !canViewLibrary) {
            setFeedTracks([]);
            setFeedNextCursor('');
            setFeedHasMore(false);
            setFeedError(null);
            return;
        }
        setFeedLoading(true);
        setFeedError(null);
        try {
            const page = await fetchHomeFeed('', FEED_PAGE_SIZE);
            setFeedTracks(page.tracks ?? []);
            setFeedNextCursor(page.nextCursor ?? '');
            setFeedHasMore(Boolean(page.hasMore));
        } catch (err) {
            setFeedError(err instanceof Error ? err.message : 'Unable to load recommendations.');
        } finally {
            setFeedLoading(false);
        }
    }, [isAuthenticated, canViewLibrary]);

    useEffect(() => {
        void loadTaste();
        void loadInitialFeed();
    }, [user?.id, loadTaste, loadInitialFeed]);

    const loadMoreFeed = useCallback(async () => {
        if (!feedHasMore || !feedNextCursor || feedLoadingMore) return;
        setFeedLoadingMore(true);
        try {
            const page = await fetchHomeFeed(feedNextCursor, FEED_PAGE_SIZE);
            setFeedTracks((prev) => {
                const seen = new Set(prev.map((item) => item.track.uuid));
                const fresh = (page.tracks ?? []).filter((item) => !seen.has(item.track.uuid));
                return [...prev, ...fresh];
            });
            setFeedNextCursor(page.nextCursor ?? '');
            setFeedHasMore(Boolean(page.hasMore));
        } catch (err) {
            setFeedError(err instanceof Error ? err.message : 'Unable to load more tracks.');
        } finally {
            setFeedLoadingMore(false);
        }
    }, [feedHasMore, feedNextCursor, feedLoadingMore]);

    const refreshRecommendations = useCallback(async () => {
        await Promise.all([loadTaste(), loadInitialFeed()]);
    }, [loadTaste, loadInitialFeed]);

    const flushSession = useCallback((session: PlaybackSessionState | null) => {
        if (!session) return;
        if (!authRef.current.isAuthenticated || !authRef.current.canStream) return;
        if (session.listenedSeconds < 0.5 && !session.sentInitialPlay) return;

        const trackDur = Math.max(1, session.track.duration_seconds || 1);
        const pct = Math.min(100, (session.listenedSeconds / trackDur) * 100);

        if (pct < 10) {
            void postListeningEvent({
                track_uuid: session.track.uuid,
                playback_session_id: session.sessionId,
                started_at: session.startedAtIso,
                listening_duration_seconds: Math.round(session.listenedSeconds * 10) / 10,
                track_duration_seconds: trackDur,
                skipped: true,
                event_type: 'skip',
            }).catch(() => undefined);
            return;
        }

        if (!session.sentComplete) {
            void postListeningEvent({
                track_uuid: session.track.uuid,
                playback_session_id: session.sessionId,
                started_at: session.startedAtIso,
                listening_duration_seconds: Math.round(session.listenedSeconds * 10) / 10,
                track_duration_seconds: trackDur,
                skipped: false,
                event_type: pct >= 90 ? 'complete' : 'play',
            }).catch(() => undefined);
        }
    }, []);

    useEffect(() => {
        const prev = sessionRef.current;
        if (prev && prev.track.uuid !== currentTrack?.uuid) {
            flushSession(prev);
            sessionRef.current = null;
        }

        if (currentTrack && sessionRef.current?.track.uuid !== currentTrack.uuid) {
            sessionRef.current = {
                track: currentTrack,
                sessionId: newSessionId(),
                startedAtIso: new Date().toISOString(),
                listenedSeconds: 0,
                sentInitialPlay: false,
                sentComplete: false,
            };
        }
    }, [currentTrack, flushSession]);

    useEffect(() => {
        if (!isPlaying || !currentTrack) return;

        const id = window.setInterval(() => {
            const session = sessionRef.current;
            if (!session || session.track.uuid !== currentTrack.uuid) return;
            session.listenedSeconds += 1;

            if (!authRef.current.isAuthenticated || !authRef.current.canStream) return;
            const trackDur = Math.max(1, session.track.duration_seconds || 1);
            const pct = (session.listenedSeconds / trackDur) * 100;

            if (pct >= 90 && !session.sentComplete) {
                session.sentComplete = true;
                session.sentInitialPlay = true;
                void postListeningEvent({
                    track_uuid: session.track.uuid,
                    playback_session_id: session.sessionId,
                    started_at: session.startedAtIso,
                    listening_duration_seconds: session.listenedSeconds,
                    track_duration_seconds: trackDur,
                    skipped: false,
                    event_type: 'complete',
                })
                    .then(() => loadTaste())
                    .catch(() => undefined);
            } else if (session.listenedSeconds >= 4 && !session.sentInitialPlay) {
                session.sentInitialPlay = true;
                void postListeningEvent({
                    track_uuid: session.track.uuid,
                    playback_session_id: session.sessionId,
                    started_at: session.startedAtIso,
                    listening_duration_seconds: session.listenedSeconds,
                    track_duration_seconds: trackDur,
                    skipped: false,
                    event_type: 'play',
                }).catch(() => undefined);
            }
        }, 1000);

        return () => window.clearInterval(id);
    }, [isPlaying, currentTrack, loadTaste]);

    useEffect(() => {
        return () => {
            flushSession(sessionRef.current);
        };
    }, [flushSession]);

    // Auto-queue next recommended tracks for normal users whenever the active track changes.
    useEffect(() => {
        if (!isNormalListener || !currentTrack) return;

        let cancelled = false;
        const mergeRecommendedNext = (similarTracks: Track[]) => {
            updateQueue((prev) => {
                const idx = prev.findIndex((t) => t.uuid === currentTrack.uuid);
                const explicitAhead = idx >= 0 ? prev.slice(idx + 1) : [];
                const seen = new Set<string>([currentTrack.uuid, ...explicitAhead.map((t) => t.uuid)]);
                const extras: Track[] = [];

                for (const candidate of [...similarTracks, ...feedTracksRef.current.map((f) => f.track)]) {
                    if (seen.has(candidate.uuid)) continue;
                    seen.add(candidate.uuid);
                    extras.push(candidate);
                    if (explicitAhead.length + extras.length >= 8) break;
                }

                return [currentTrack, ...explicitAhead, ...extras];
            });
        };

        mergeRecommendedNext([]);

        void fetchSimilarTracks(currentTrack.uuid, '', 6)
            .then((page) => {
                if (cancelled) return;
                mergeRecommendedNext((page.tracks ?? []).map((item) => item.track));
            })
            .catch(() => undefined);

        return () => {
            cancelled = true;
        };
    }, [isNormalListener, currentTrack, updateQueue]);

    const toggleLike = useCallback(
        async (track: Track) => {
            if (!isAuthenticated) return;
            const nextLiked = !likedUuids.has(track.uuid);
            setLikedUuids((prev) => {
                const copy = new Set(prev);
                if (nextLiked) copy.add(track.uuid);
                else copy.delete(track.uuid);
                return copy;
            });
            try {
                await toggleTrackLikeRequest(track.uuid, nextLiked);
                void loadTaste();
            } catch {
                setLikedUuids((prev) => {
                    const copy = new Set(prev);
                    if (nextLiked) copy.delete(track.uuid);
                    else copy.add(track.uuid);
                    return copy;
                });
            }
        },
        [isAuthenticated, likedUuids, loadTaste],
    );

    const toggleSave = useCallback(
        async (track: Track) => {
            if (!isAuthenticated) return;
            const nextSaved = !savedUuids.has(track.uuid);
            setSavedUuids((prev) => {
                const copy = new Set(prev);
                if (nextSaved) copy.add(track.uuid);
                else copy.delete(track.uuid);
                return copy;
            });
            try {
                await toggleTrackSaveRequest(track.uuid, nextSaved);
                void loadTaste();
            } catch {
                setSavedUuids((prev) => {
                    const copy = new Set(prev);
                    if (nextSaved) copy.delete(track.uuid);
                    else copy.add(track.uuid);
                    return copy;
                });
            }
        },
        [isAuthenticated, savedUuids, loadTaste],
    );

    const updateOnboarding = useCallback(
        async (genres: string[]) => {
            if (!isAuthenticated) return;
            await saveOnboardingGenres(genres);
            await refreshRecommendations();
        },
        [isAuthenticated, refreshRecommendations],
    );

    const recordClick = useCallback(
        (trackUuid: string, source = 'home_feed') => {
            if (!isAuthenticated || !canViewLibrary) return;
            void postRecommendationClick(trackUuid, source).catch(() => undefined);
        },
        [isAuthenticated, canViewLibrary],
    );

    return (
        <RecommendationContext.Provider
            value={{
                feedTracks,
                feedNextCursor,
                feedHasMore,
                feedLoading,
                feedLoadingMore,
                feedError,
                loadMoreFeed,
                refreshRecommendations,
                taste,
                tasteLoading,
                updateOnboarding,
                likedUuids,
                savedUuids,
                toggleLike,
                toggleSave,
                recordClick,
            }}
        >
            {children}
        </RecommendationContext.Provider>
    );
}

export function useRecommendations(): RecommendationContextValue {
    const ctx = useContext(RecommendationContext);
    if (!ctx) {
        throw new Error('useRecommendations must be used inside <RecommendationProvider>');
    }
    return ctx;
}
