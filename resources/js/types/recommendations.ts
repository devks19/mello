import type { Track } from './music';

export interface GenrePreferenceSummary {
    genre: string;
    decayed_score: number;
    normalized_score: number;
    interaction_count: number;
}

export interface ArtistPreferenceSummary {
    artist: string;
    decayed_score: number;
    normalized_score: number;
    interaction_count: number;
}

export interface TasteProfile {
    user_id: number;
    onboarding_genres: string[];
    top_genres: GenrePreferenceSummary[];
    top_artists: ArtistPreferenceSummary[];
    top_tracks: Track[];
    liked_tracks_count: number;
    saved_tracks_count: number;
    liked_track_uuids: string[];
    saved_track_uuids: string[];
    total_plays: number;
    is_cold_start: boolean;
}

export interface SimilarTrackItem {
    track: Track;
    similarity_score: number;
    genre_score: number;
    tag_score: number;
    artist_score: number;
    language_score: number;
    mood_score: number;
    bpm_score: number;
}

export interface SimilarTracksPage {
    tracks: SimilarTrackItem[];
    nextCursor: string;
    hasMore: boolean;
}

export interface RecommendedTrackItem {
    track: Track;
    recommendation_score: number;
    source: string;
    position: number;
}

export interface HomeFeedPage {
    tracks: RecommendedTrackItem[];
    nextCursor: string;
    hasMore: boolean;
    batchId?: number;
}

export interface RecommendationAnalyticsSummary {
    impressions: number;
    clicks: number;
    play_starts: number;
    completions: number;
    skips: number;
    likes: number;
    saves: number;
    playlist_adds: number;
    repeats: number;
    click_through_rate: number;
    recommendation_to_play_rate: number;
    average_listening_duration: number;
    completion_rate: number;
    skip_rate: number;
    repeat_listening_rate: number;
}
