import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AlbumArt } from '../../components/AlbumArt';
import { CreatePlaylistModal } from '../../components/CreatePlaylistModal';
import { ForYouPlaylistCard } from '../../components/ForYouPlaylistCard';
import { PauseIcon, PlayIcon } from '../../components/Icons';
import { useAuth } from '../../hooks/useAuth';
import { useChunkedPlayer } from '../../hooks/useChunkedPlayer';
import { useRecommendations } from '../../hooks/useRecommendations';
import MusicShell from '../../layouts/MusicShell';
import { GUEST_LAST_PLAYED_KEY, formatBytes, formatDuration } from '../../types/music';
import type { LastPlayedState, Playlist, Track } from '../../types/music';

interface Props {
    tracks: Track[];
    playlists: Playlist[];
    publicPlaylists?: Playlist[];
    genres: string[];
    lastPlayed?: LastPlayedState | null;
}

const MAX_VISIBLE_GENRES = 4;
const GUEST_PAGE_SIZE = 6;

const SOURCE_LABELS: Record<string, { label: string; className: string }> = {
    hybrid: {
        label: 'Personalized Mix',
        className: 'bg-red-600/12 text-red-600 dark:bg-red-500/20 dark:text-red-300',
    },
    content: {
        label: 'Similar Sound',
        className: 'bg-rose-500/12 text-rose-600 dark:bg-rose-500/20 dark:text-rose-300',
    },
    collaborative: {
        label: 'Listeners Also Liked',
        className: 'bg-violet-500/12 text-violet-700 dark:bg-violet-500/20 dark:text-violet-300',
    },
    discovery: {
        label: 'Discovery Pick',
        className: 'bg-amber-500/12 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300',
    },
    cold_start: {
        label: 'Trending & Onboarding',
        className: 'bg-black/[0.05] text-zinc-700 dark:bg-white/[0.08] dark:text-zinc-300',
    },
};

function trackMatchesFilter(t: Track, genre: string, rawQuery: string): boolean {
    if (genre !== 'All' && t.genre !== genre) return false;
    const q = rawQuery.trim().toLowerCase();
    if (!q) return true;
    return (
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q) ||
        t.genre.toLowerCase().includes(q) ||
        (t.tags ?? []).some((tag) => tag.toLowerCase().includes(q))
    );
}

export default function LibraryIndex({ tracks, playlists, publicPlaylists = [], genres, lastPlayed = null }: Props) {
    const { isAuthenticated, can } = useAuth();
    const canCreatePlaylists = isAuthenticated && can('playlists.create');
    const canUpdatePlaylists = isAuthenticated && can('playlists.update');
    const canStream = can('tracks.stream');
    const showChunkStats = can('admin.access');
    const { currentTrack, currentTime, isPlaying, playTrack, togglePlayPause, playCountOverrides, chunkStates } =
        useChunkedPlayer();
    const {
        feedTracks,
        feedHasMore,
        feedLoading,
        feedLoadingMore,
        feedError,
        loadMoreFeed,
        refreshRecommendations,
        likedUuids,
        savedUuids,
        toggleLike,
        toggleSave,
        recordClick,
    } = useRecommendations();

    const [search, setSearch] = useState('');
    const [selectedGenre, setSelectedGenre] = useState<string>('All');
    const [genreOverflowOpen, setGenreOverflowOpen] = useState(false);
    const genreOverflowRef = useRef<HTMLDivElement | null>(null);
    const feedSentinelRef = useRef<HTMLDivElement | null>(null);
    const [guestVisibleCount, setGuestVisibleCount] = useState(GUEST_PAGE_SIZE);
    const [playlistMenuTrackId, setPlaylistMenuTrackId] = useState<number | null>(null);
    const playlistMenuRef = useRef<HTMLDivElement | null>(null);
    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [createModalTrackId, setCreateModalTrackId] = useState<number | null>(null);
    const [guestLastPlayed, setGuestLastPlayed] = useState<LastPlayedState | null>(null);

    useEffect(() => {
        if (playlistMenuTrackId === null) return;
        const onPointerDown = (e: MouseEvent) => {
            if (playlistMenuRef.current && !playlistMenuRef.current.contains(e.target as Node)) {
                setPlaylistMenuTrackId(null);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setPlaylistMenuTrackId(null);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [playlistMenuTrackId]);

    useEffect(() => {
        if (isAuthenticated || lastPlayed) {
            setGuestLastPlayed(null);
            return;
        }
        try {
            const raw = localStorage.getItem(GUEST_LAST_PLAYED_KEY);
            if (!raw) return;
            const parsed = JSON.parse(raw) as { track_uuid?: string; position_seconds?: number };
            if (!parsed.track_uuid) return;
            const found = tracks.find((t) => t.uuid === parsed.track_uuid);
            if (found) {
                setGuestLastPlayed({
                    track: found,
                    position_seconds: Math.max(0, Number(parsed.position_seconds) || 0),
                });
            }
        } catch {
            // Ignore malformed localStorage state.
        }
    }, [isAuthenticated, lastPlayed, tracks]);

    useEffect(() => {
        if (!genreOverflowOpen) return;
        const onPointerDown = (e: MouseEvent) => {
            if (genreOverflowRef.current && !genreOverflowRef.current.contains(e.target as Node)) {
                setGenreOverflowOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setGenreOverflowOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [genreOverflowOpen]);

    const { primaryGenres, overflowGenres } = useMemo(() => {
        const all = ['All', ...genres];
        if (all.length <= MAX_VISIBLE_GENRES) {
            return { primaryGenres: all, overflowGenres: [] as string[] };
        }
        const primary = all.slice(0, MAX_VISIBLE_GENRES);
        const overflow = all.slice(MAX_VISIBLE_GENRES);

        // Keep active overflow genre visible inside the 4 primary tabs.
        const activeInOverflowIdx = overflow.indexOf(selectedGenre);
        if (activeInOverflowIdx >= 0) {
            const replaced = primary[MAX_VISIBLE_GENRES - 1];
            primary[MAX_VISIBLE_GENRES - 1] = selectedGenre;
            overflow[activeInOverflowIdx] = replaced;
        }
        return { primaryGenres: primary, overflowGenres: overflow };
    }, [genres, selectedGenre]);

    const filteredGuestTracks = useMemo(() => {
        return tracks.filter((t) => trackMatchesFilter(t, selectedGenre, search));
    }, [search, selectedGenre, tracks]);

    useEffect(() => {
        setGuestVisibleCount(GUEST_PAGE_SIZE);
    }, [search, selectedGenre]);

    const displayedFeedItems = useMemo(() => {
        if (isAuthenticated) {
            return feedTracks
                .filter((item) => trackMatchesFilter(item.track, selectedGenre, search))
                .map((item) => ({
                    track: item.track,
                    source: item.source,
                    score: item.recommendation_score,
                }));
        }
        return filteredGuestTracks.slice(0, guestVisibleCount).map((track) => ({
            track,
            source: undefined,
            score: undefined,
        }));
    }, [isAuthenticated, feedTracks, filteredGuestTracks, guestVisibleCount, selectedGenre, search]);

    const displayedQueue = useMemo(() => displayedFeedItems.map((item) => item.track), [displayedFeedItems]);
    const hasMoreFeed = isAuthenticated ? feedHasMore : guestVisibleCount < filteredGuestTracks.length;

    useEffect(() => {
        const sentinel = feedSentinelRef.current;
        if (!sentinel || !hasMoreFeed) return;

        const observer = new IntersectionObserver(
            (entries) => {
                if (!entries.some((entry) => entry.isIntersecting)) return;
                if (isAuthenticated) {
                    if (!feedLoading && !feedLoadingMore) {
                        void loadMoreFeed();
                    }
                } else {
                    setGuestVisibleCount((prev) => prev + GUEST_PAGE_SIZE);
                }
            },
            { rootMargin: '250px' },
        );
        observer.observe(sentinel);
        return () => observer.disconnect();
    }, [hasMoreFeed, isAuthenticated, feedLoading, feedLoadingMore, loadMoreFeed]);

    const savedResume = lastPlayed ?? guestLastPlayed;
    const heroState = useMemo(() => {
        if (currentTrack) {
            return {
                track: currentTrack,
                position: currentTime,
                isLive: true,
                isResume: false,
            };
        }
        if (savedResume) {
            return {
                track: savedResume.track,
                position: savedResume.position_seconds,
                isLive: false,
                isResume: true,
            };
        }
        if (tracks[0]) {
            return {
                track: tracks[0],
                position: 0,
                isLive: false,
                isResume: false,
            };
        }
        return null;
    }, [currentTime, currentTrack, savedResume, tracks]);

    const featuredTrack = heroState?.track ?? null;

    const addTrackToPlaylist = (playlistUuid: string, trackId: number) => {
        setPlaylistMenuTrackId(null);
        router.post(`/playlists/${playlistUuid}/tracks`, { track_id: trackId }, { preserveScroll: true });
    };

    return (
        <>
            <Head title="mello" />

            <div className="space-y-8">
                {/* Header */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
                            Home
                        </h1>
                        <p className="mt-1 text-sm text-red-600/85 dark:text-red-400/85">
                            You listen we match your taste!
                        </p>
                    </div>
                    <div className="flex items-center gap-2.5">
                        {canStream && displayedQueue.length > 0 && (
                            <button
                                type="button"
                                onClick={() => playTrack(displayedQueue[0], displayedQueue)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-red-600/20 transition hover:from-red-500 hover:to-rose-500"
                            >
                                <PlayIcon className="h-3.5 w-3.5" />
                                <span>Play Queue ({displayedQueue.length})</span>
                            </button>
                        )}
                        {canCreatePlaylists && (
                            <button
                                type="button"
                                onClick={() => {
                                    setCreateModalTrackId(null);
                                    setCreateModalOpen(true);
                                }}
                                className="rounded-xl bg-white/90 px-4 py-2 text-xs font-medium text-zinc-950 shadow-2xs transition hover:bg-white dark:bg-red-950/35 dark:text-red-100 dark:hover:bg-red-900/40"
                            >
                                + New Playlist
                            </button>
                        )}
                    </div>
                </div>

                {/* Featured Hero Card */}
                {featuredTrack && heroState && (
                    <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-white via-rose-50/75 to-red-100/60 p-5 shadow-sm sm:p-6 dark:from-red-950/80 dark:via-[#140407] dark:to-[#070204]">
                        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                            <AlbumArt
                                track={featuredTrack}
                                variant="cover"
                                priority
                                className="h-36 w-36 shrink-0 rounded-2xl shadow-lg sm:h-44 sm:w-44"
                            />
                            <div className="min-w-0 flex-1 space-y-3">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full bg-red-600/12 px-2.5 py-0.5 text-[11px] font-semibold text-red-600 dark:bg-red-500/20 dark:text-red-300">
                                        {heroState.isLive && isPlaying
                                            ? 'NOW STREAMING'
                                            : heroState.isResume || heroState.isLive
                                              ? 'CONTINUE LISTENING'
                                              : 'READY TO STREAM'}
                                    </span>
                                    <span className="rounded-full bg-black/[0.05] px-2.5 py-0.5 font-mono text-[11px] text-zinc-800 dark:bg-black/60 dark:text-zinc-300">
                                        {showChunkStats
                                            ? `${featuredTrack.bpm} BPM · ${featuredTrack.buffer_seconds || 2}s/chunk · ${formatBytes(featuredTrack.file_size)} · ${Math.ceil(featuredTrack.file_size / (featuredTrack.chunk_size || 65536))} chunks`
                                            : `${featuredTrack.bpm} BPM · ${featuredTrack.genre}`}
                                    </span>
                                    {(heroState.isResume || heroState.isLive) && heroState.position > 0 && (
                                        <span className="rounded-full bg-red-500/12 px-2.5 py-0.5 font-mono text-[11px] text-red-600 dark:text-red-300">
                                            Left off at {formatDuration(heroState.position)} /{' '}
                                            {formatDuration(featuredTrack.duration_seconds)}
                                        </span>
                                    )}
                                </div>

                                <div>
                                    <h2 className="truncate text-2xl font-bold text-zinc-950 dark:text-white">
                                        {featuredTrack.title}
                                    </h2>
                                    <p className="text-sm text-red-600 dark:text-red-300">
                                        {featuredTrack.artist} —{' '}
                                        <span className="text-red-600/80 dark:text-red-200">{featuredTrack.album}</span>
                                    </p>
                                    {(heroState.isResume || heroState.isLive) && featuredTrack.duration_seconds > 0 && (
                                        <div className="mt-2.5 max-w-md">
                                            <div className="h-1.5 overflow-hidden rounded-full bg-red-200/70 dark:bg-red-950/70">
                                                <div
                                                    className="h-full rounded-full bg-gradient-to-r from-red-600 to-rose-500 transition-all"
                                                    style={{
                                                        width: `${Math.min(100, Math.max(2, (heroState.position / featuredTrack.duration_seconds) * 100))}%`,
                                                    }}
                                                />
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="flex flex-wrap items-center gap-3 pt-1">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (currentTrack?.id === featuredTrack.id) {
                                                togglePlayPause();
                                            } else {
                                                playTrack(featuredTrack, tracks, heroState.position);
                                            }
                                        }}
                                        className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-red-600/25 transition hover:bg-red-500"
                                    >
                                        {currentTrack?.id === featuredTrack.id && isPlaying ? (
                                            <>
                                                <PauseIcon className="h-3.5 w-3.5" />
                                                <span>Pause</span>
                                            </>
                                        ) : (
                                            <>
                                                <PlayIcon className="h-3.5 w-3.5" />
                                                <span>
                                                    {heroState.isResume && heroState.position >= 1
                                                        ? `Continue (${formatDuration(heroState.position)})`
                                                        : heroState.isResume
                                                          ? 'Continue Listening'
                                                          : 'Stream Track'}
                                                </span>
                                            </>
                                        )}
                                    </button>
                                    {tracks.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const alt = tracks.find((t) => t.id !== featuredTrack.id) ?? tracks[0];
                                                playTrack(alt, tracks);
                                            }}
                                            className="rounded-xl bg-white/90 px-3.5 py-2 text-xs font-medium text-zinc-950 shadow-2xs transition hover:bg-white dark:bg-red-950/35 dark:text-red-100 dark:hover:bg-red-900/40"
                                        >
                                            ⚡ Switch Song Concurrently
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </section>
                )}

                {/* For You (Admin-curated Public Catalog Playlists) */}
                {publicPlaylists.length > 0 && (
                    <section className="space-y-3.5">
                        <div className="flex items-center justify-between">
                            <div>
                                <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
                                    For You
                                </h2>
                                <p className="text-xs text-red-600/80 dark:text-zinc-400">
                                    Curated collections featured across every listener&apos;s Home Feed.
                                </p>
                            </div>
                            <Link
                                href="/playlists"
                                className="text-xs font-medium text-red-600 hover:underline dark:text-red-400"
                            >
                                View All Playlists →
                            </Link>
                        </div>

                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                            {publicPlaylists.map((playlist) => (
                                <ForYouPlaylistCard
                                    key={playlist.id}
                                    playlist={playlist}
                                    canStream={canStream}
                                    onPlay={playTrack}
                                />
                            ))}
                        </div>
                    </section>
                )}

                {/* Personalized Infinite Recommendation Feed */}
                <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                            <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">
                                {isAuthenticated ? 'Recommended For You' : 'Discovery Feed'}
                            </h2>
                            <p className="text-xs text-red-600/80 dark:text-zinc-400">
                                {isAuthenticated
                                    ? 'Curated for your listening profile and loaded incrementally as you scroll.'
                                    : 'Tracks load incrementally as you scroll. Sign in for personalized recommendations.'}
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            {isAuthenticated ? (
                                <button
                                    type="button"
                                    onClick={() => void refreshRecommendations()}
                                    disabled={feedLoading}
                                    className="rounded-xl bg-white/90 px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-2xs transition hover:bg-white disabled:opacity-50 dark:bg-red-950/35 dark:text-red-300 dark:hover:bg-red-900/40"
                                >
                                    {feedLoading ? 'Refreshing...' : 'Refresh Feed'}
                                </button>
                            ) : (
                                <Link
                                    href="/login"
                                    className="rounded-xl bg-red-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500"
                                >
                                    Sign in to Personalize
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* Search & Genre Filters (4 visible + +N overflow) */}
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Genres">
                            {primaryGenres.map((genre) => (
                                <button
                                    key={genre}
                                    type="button"
                                    role="tab"
                                    aria-selected={selectedGenre === genre}
                                    onClick={() => setSelectedGenre(genre)}
                                    className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                                        selectedGenre === genre
                                            ? 'bg-red-600 text-white shadow-xs shadow-red-600/20'
                                            : 'bg-white/85 text-zinc-900 hover:bg-white dark:bg-[#120407]/80 dark:text-zinc-300 dark:hover:bg-red-950/60 dark:hover:text-white'
                                    }`}
                                >
                                    {genre}
                                </button>
                            ))}

                            {overflowGenres.length > 0 && (
                                <div className="relative" ref={genreOverflowRef}>
                                    <button
                                        type="button"
                                        aria-haspopup="menu"
                                        aria-expanded={genreOverflowOpen}
                                        onClick={() => setGenreOverflowOpen((v) => !v)}
                                        className="inline-flex items-center gap-1 rounded-full bg-white/85 px-3 py-1 text-xs font-semibold text-red-600 transition hover:bg-white dark:bg-[#120407]/80 dark:text-red-300 dark:hover:bg-red-950/60"
                                    >
                                        <span>+{overflowGenres.length}</span>
                                        <svg
                                            className={`h-3 w-3 transition-transform ${genreOverflowOpen ? 'rotate-180' : ''}`}
                                            viewBox="0 0 20 20"
                                            fill="currentColor"
                                        >
                                            <path
                                                fillRule="evenodd"
                                                d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                                                clipRule="evenodd"
                                            />
                                        </svg>
                                    </button>

                                    {genreOverflowOpen && (
                                        <div
                                            role="menu"
                                            className="absolute left-0 z-30 mt-1.5 max-h-64 w-52 overflow-y-auto rounded-xl bg-white p-1.5 shadow-xl dark:bg-[#0d0306]"
                                        >
                                            {overflowGenres.map((genre) => (
                                                <button
                                                    key={genre}
                                                    type="button"
                                                    role="menuitem"
                                                    onClick={() => {
                                                        setSelectedGenre(genre);
                                                        setGenreOverflowOpen(false);
                                                    }}
                                                    className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-zinc-900 transition hover:bg-rose-50 hover:text-red-600 dark:text-zinc-300 dark:hover:bg-red-950/40 dark:hover:text-red-300"
                                                >
                                                    <span className="truncate">{genre}</span>
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Filter feed by title, artist, tag..."
                            className="w-full rounded-xl border border-black/10 bg-white/90 px-3.5 py-2 text-xs text-zinc-950 placeholder-zinc-400 focus:border-red-500 focus:outline-none sm:w-64 dark:border-white/10 dark:bg-[#120407]/85 dark:text-white dark:placeholder-zinc-500"
                        />
                    </div>

                    {feedError && isAuthenticated && (
                        <div className="rounded-xl bg-red-500/10 px-4 py-3 text-xs text-red-700 dark:text-red-300">
                            {feedError}
                        </div>
                    )}

                    {/* Infinite Recommendation Track Feed */}
                    <div className="overflow-visible rounded-2xl bg-white/90 shadow-xs dark:bg-[#0d0306]/85">
                        {isAuthenticated && feedLoading ? (
                            <div className="divide-y divide-black/[0.04] dark:divide-white/[0.05]">
                                {Array.from({ length: 4 }).map((_, i) => (
                                    <div key={i} className="flex items-center gap-3.5 px-4 py-3.5 sm:px-5">
                                        <div className="h-12 w-12 animate-pulse rounded-lg bg-zinc-200 dark:bg-zinc-800" />
                                        <div className="flex-1 space-y-2">
                                            <div className="h-3.5 w-44 animate-pulse rounded bg-zinc-200 dark:bg-zinc-800" />
                                            <div className="h-3 w-28 animate-pulse rounded bg-zinc-100 dark:bg-zinc-900" />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : displayedFeedItems.length === 0 ? (
                            <div className="p-10 text-center text-sm text-zinc-500">
                                {isAuthenticated && hasMoreFeed
                                    ? 'No loaded feed tracks match this filter yet.'
                                    : 'No recommendations match your filter.'}
                                {hasMoreFeed && (
                                    <div className="mt-3">
                                        <button
                                            type="button"
                                            disabled={feedLoadingMore}
                                            onClick={() => {
                                                if (isAuthenticated) {
                                                    void loadMoreFeed();
                                                } else {
                                                    setGuestVisibleCount((prev) => prev + GUEST_PAGE_SIZE);
                                                }
                                            }}
                                            className="rounded-xl bg-rose-50 px-4 py-1.5 text-xs font-medium text-zinc-900 hover:bg-rose-100 dark:bg-zinc-900 dark:text-zinc-200"
                                        >
                                            {feedLoadingMore ? 'Loading more...' : 'Load Next Batch'}
                                        </button>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="divide-y divide-black/[0.04] dark:divide-white/[0.05]">
                                {displayedFeedItems.map((item, idx) => {
                                    const { track, source } = item;
                                    const isCurrent = currentTrack?.id === track.id;
                                    const plays = playCountOverrides[track.id] ?? track.play_count;
                                    const totalChunks = Math.max(
                                        1,
                                        Math.ceil(track.file_size / (track.chunk_size || 65536)),
                                    );
                                    const buffered = isCurrent
                                        ? chunkStates.filter((s) => s === 'buffered' || s === 'playing').length
                                        : 0;
                                    const sourceMeta = source ? SOURCE_LABELS[source] : null;

                                    const handlePlay = () => {
                                        if (isCurrent) {
                                            togglePlayPause();
                                            return;
                                        }
                                        if (isAuthenticated && source) {
                                            recordClick(track.uuid, 'home_feed');
                                        }
                                        if (isAuthenticated && !showChunkStats) {
                                            // Normal user: play single track so recommendations auto-queue into Up Next.
                                            playTrack(track, [track]);
                                        } else {
                                            playTrack(track, displayedQueue);
                                        }
                                    };

                                    return (
                                        <div
                                            key={track.uuid}
                                            className={`group relative flex items-center gap-3.5 px-4 py-3 transition sm:px-5 ${
                                                isCurrent
                                                    ? 'bg-red-600/10 dark:bg-red-600/20'
                                                    : 'hover:bg-rose-50/75 dark:hover:bg-red-950/35'
                                            }`}
                                        >
                                            <span className="flex w-5 items-center justify-center font-mono text-xs text-zinc-400 dark:text-zinc-500">
                                                {isCurrent && isPlaying ? (
                                                    <PlayIcon className="h-3.5 w-3.5 text-red-600 dark:text-red-400" />
                                                ) : (
                                                    idx + 1
                                                )}
                                            </span>

                                            <button
                                                type="button"
                                                onClick={handlePlay}
                                                className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg"
                                            >
                                                <AlbumArt track={track} variant="thumb" className="h-full w-full" />
                                                <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-white opacity-0 transition group-hover:opacity-100">
                                                    {isCurrent && isPlaying ? (
                                                        <PauseIcon className="h-4 w-4" />
                                                    ) : (
                                                        <PlayIcon className="ml-0.5 h-4 w-4" />
                                                    )}
                                                </span>
                                            </button>

                                            <button
                                                type="button"
                                                onClick={handlePlay}
                                                className="min-w-0 flex-1 text-left"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <span
                                                        className={`truncate text-sm font-semibold ${
                                                            isCurrent
                                                                ? 'text-red-600 dark:text-red-300'
                                                                : 'text-zinc-950 group-hover:text-red-600 dark:text-white dark:group-hover:text-red-300'
                                                        }`}
                                                    >
                                                        {track.title}
                                                    </span>
                                                    {sourceMeta && (
                                                        <span
                                                            className={`hidden shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${sourceMeta.className}`}
                                                        >
                                                            {sourceMeta.label}
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="truncate text-xs text-red-600/80 dark:text-zinc-400">
                                                    {track.artist} · {track.album}
                                                    {showChunkStats && track.tags && track.tags.length > 0 && (
                                                        <span className="ml-2 text-[11px] text-red-600 dark:text-red-400/80">
                                                            {track.tags
                                                                .slice(0, 3)
                                                                .map((t) => `#${t}`)
                                                                .join(' ')}
                                                        </span>
                                                    )}
                                                </div>
                                            </button>

                                            <div className="hidden items-center gap-2 md:flex">
                                                <span className="rounded-full bg-red-600/10 px-2.5 py-0.5 text-[11px] text-red-600 dark:bg-red-950/50 dark:text-red-300">
                                                    {track.genre}
                                                </span>
                                                {showChunkStats &&
                                                    (isCurrent ? (
                                                        <span className="rounded-full bg-red-500/15 px-2.5 py-0.5 font-mono text-[11px] text-red-600 dark:text-red-300">
                                                            {buffered}/{totalChunks} chunks
                                                        </span>
                                                    ) : (
                                                        <span className="font-mono text-[11px] text-zinc-500">
                                                            {totalChunks} chunks · {formatBytes(track.file_size)}
                                                        </span>
                                                    ))}
                                            </div>

                                            <div className="hidden w-20 text-right font-mono text-xs text-zinc-500 sm:block">
                                                {plays} {plays === 1 ? 'listener' : 'listeners'}
                                            </div>

                                            <div className="w-12 text-right font-mono text-xs text-zinc-500 dark:text-zinc-400">
                                                {formatDuration(track.duration_seconds)}
                                            </div>

                                            {isAuthenticated && (
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => void toggleLike(track)}
                                                        title={
                                                            likedUuids.has(track.uuid) ? 'Unlike track' : 'Like track'
                                                        }
                                                        className={`rounded-lg px-2 py-1 text-xs transition ${
                                                            likedUuids.has(track.uuid)
                                                                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-300'
                                                                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-white'
                                                        }`}
                                                    >
                                                        {likedUuids.has(track.uuid) ? '♥' : '♡'}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => void toggleSave(track)}
                                                        title={
                                                            savedUuids.has(track.uuid)
                                                                ? 'Remove from saved'
                                                                : 'Save track'
                                                        }
                                                        className={`rounded-lg px-2 py-1 text-xs transition ${
                                                            savedUuids.has(track.uuid)
                                                                ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                                                : 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-900 dark:hover:text-white'
                                                        }`}
                                                    >
                                                        {savedUuids.has(track.uuid) ? '★' : '☆'}
                                                    </button>
                                                </div>
                                            )}

                                            {(canUpdatePlaylists || canCreatePlaylists) && (
                                                <div
                                                    className="relative"
                                                    ref={playlistMenuTrackId === track.id ? playlistMenuRef : null}
                                                >
                                                    <button
                                                        type="button"
                                                        aria-expanded={playlistMenuTrackId === track.id}
                                                        onClick={() =>
                                                            setPlaylistMenuTrackId(
                                                                playlistMenuTrackId === track.id ? null : track.id,
                                                            )
                                                        }
                                                        className="rounded-lg bg-black/[0.05] px-2.5 py-1 text-xs text-zinc-900 hover:bg-red-600/12 hover:text-red-600 dark:bg-white/[0.07] dark:text-zinc-300 dark:hover:bg-red-950/50 dark:hover:text-red-300"
                                                    >
                                                        + Playlist
                                                    </button>

                                                    {playlistMenuTrackId === track.id && (
                                                        <div
                                                            className={`absolute right-0 z-50 w-56 rounded-xl bg-white p-1.5 shadow-2xl dark:bg-[#0d0306] ${
                                                                idx >= displayedFeedItems.length - 2
                                                                    ? 'bottom-full mb-1.5'
                                                                    : 'mt-1.5'
                                                            }`}
                                                        >
                                                            <div className="px-2 py-1 text-[10px] font-semibold text-red-600/80 uppercase dark:text-red-400/75">
                                                                Add to Playlist
                                                            </div>
                                                            {playlists.length === 0 || !canUpdatePlaylists ? (
                                                                canCreatePlaylists && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => {
                                                                            setPlaylistMenuTrackId(null);
                                                                            setCreateModalTrackId(track.id);
                                                                            setCreateModalOpen(true);
                                                                        }}
                                                                        className="w-full rounded-lg px-2.5 py-1.5 text-left text-xs text-red-600 hover:bg-rose-50 dark:text-red-400 dark:hover:bg-red-950/40"
                                                                    >
                                                                        + Create new playlist
                                                                    </button>
                                                                )
                                                            ) : (
                                                                <>
                                                                    <div className="max-h-48 overflow-y-auto">
                                                                        {playlists.map((pl) => {
                                                                            const alreadyIn = Boolean(
                                                                                pl.tracks?.some(
                                                                                    (t) => t.id === track.id,
                                                                                ),
                                                                            );
                                                                            return (
                                                                                <button
                                                                                    key={pl.id}
                                                                                    type="button"
                                                                                    disabled={alreadyIn}
                                                                                    onClick={() =>
                                                                                        addTrackToPlaylist(
                                                                                            pl.uuid,
                                                                                            track.id,
                                                                                        )
                                                                                    }
                                                                                    className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs transition ${
                                                                                        alreadyIn
                                                                                            ? 'cursor-default text-red-600 dark:text-red-400'
                                                                                            : 'text-zinc-900 hover:bg-rose-50 hover:text-red-600 dark:text-zinc-200 dark:hover:bg-red-950/40 dark:hover:text-red-300'
                                                                                    }`}
                                                                                >
                                                                                    <span className="truncate">
                                                                                        {pl.name}
                                                                                    </span>
                                                                                    <span className="ml-2 shrink-0 text-[10px]">
                                                                                        {alreadyIn
                                                                                            ? '✓ Added'
                                                                                            : '+ Add'}
                                                                                    </span>
                                                                                </button>
                                                                            );
                                                                        })}
                                                                    </div>
                                                                    {canCreatePlaylists && (
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => {
                                                                                setPlaylistMenuTrackId(null);
                                                                                setCreateModalTrackId(track.id);
                                                                                setCreateModalOpen(true);
                                                                            }}
                                                                            className="mt-1 w-full rounded-lg px-2.5 py-1.5 text-left text-xs font-medium text-red-600 hover:bg-rose-50 dark:text-red-400 dark:hover:bg-red-950/40"
                                                                        >
                                                                            + New playlist with song
                                                                        </button>
                                                                    )}
                                                                </>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {hasMoreFeed ? (
                        <div ref={feedSentinelRef} className="flex flex-col items-center gap-2 pt-2">
                            <button
                                type="button"
                                disabled={isAuthenticated && feedLoadingMore}
                                onClick={() => {
                                    if (isAuthenticated) {
                                        void loadMoreFeed();
                                    } else {
                                        setGuestVisibleCount((prev) => prev + GUEST_PAGE_SIZE);
                                    }
                                }}
                                className="rounded-xl bg-white/90 px-5 py-2 text-xs font-semibold text-zinc-900 shadow-xs transition hover:bg-white disabled:opacity-50 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            >
                                {isAuthenticated && feedLoadingMore
                                    ? 'Loading next recommendations...'
                                    : 'Load More Recommendations'}
                            </button>
                        </div>
                    ) : (
                        displayedFeedItems.length > 0 && (
                            <div className="py-2 text-center text-xs text-zinc-500">
                                {isAuthenticated
                                    ? 'End of current recommendation batch · Refresh Feed for fresh picks.'
                                    : 'Showing all available discovery tracks.'}
                            </div>
                        )
                    )}
                </section>
            </div>

            <CreatePlaylistModal
                open={createModalOpen}
                onClose={() => {
                    setCreateModalOpen(false);
                    setCreateModalTrackId(null);
                }}
                tracks={tracks}
                initialTrackId={createModalTrackId}
            />
        </>
    );
}

LibraryIndex.layout = MusicShell;
