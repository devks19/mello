export interface Track {
    id: number;
    uuid: string;
    title: string;
    artist: string;
    album: string;
    genre: string;
    tags?: string[];
    language?: string;
    mood?: string;
    is_published?: boolean;
    released_at?: string | null;
    duration_seconds: number;
    bpm: number;
    accent_color: string;
    art_hash: string;
    art_path: string | null;
    audio_path: string;
    audio_mime: string;
    file_size: number;
    chunk_size: number;
    buffer_seconds: number;
    play_count: number;
    waveform: number[];
    created_at: string;
    updated_at: string;
}

export interface PlaylistTrackJoin {
    position: number;
    created_at: string;
}

export type PlaylistTrack = Track & {
    join: PlaylistTrackJoin;
};

export interface Genre {
    id: number;
    name: string;
    slug: string;
    description: string;
    created_at: string;
    updated_at: string;
}

export interface Playlist {
    id: number;
    uuid: string;
    user_id?: number | null;
    is_public?: boolean;
    name: string;
    description: string | null;
    art_hash: string;
    art_path: string | null;
    tracks_count?: number;
    tracks?: PlaylistTrack[];
    created_at: string;
    updated_at: string;
}

export interface LastPlayedState {
    track: Track;
    position_seconds: number;
}

export type ChunkState = 'idle' | 'fetching' | 'buffered' | 'playing';

export interface ChunkEvent {
    id: string;
    trackId: number;
    trackTitle: string;
    chunkIndex: number;
    chunkTotal: number;
    range: string;
    status: number;
    bytes: number;
    durationMs: number;
    aborted?: boolean;
}

export interface ArtworkProbeResult {
    trackId: number;
    trackTitle: string;
    variant: 'thumb' | 'cover';
    httpStatus: number;
    cacheStatus: string;
    etag: string;
    dimensions: string;
    bytes: number;
    cacheControl: string;
    durationMs: number;
}

export interface RoleSummary {
    id: number;
    name: string;
    slug: string;
    is_system: boolean;
}

export interface PermissionItem {
    id: number;
    key: string;
    name: string;
    module: string;
    description: string;
}

export interface RoleRecord extends RoleSummary {
    description: string;
    permissions?: PermissionItem[];
    users_count?: number;
    created_at: string;
    updated_at: string;
}

export interface AuthUser {
    id: number;
    name: string;
    email: string;
    role_id: number | null;
    role?: RoleSummary | null;
}

export interface AuthSharedProps {
    user: AuthUser | null;
    role: RoleSummary | null;
    permissions: string[];
}

export const GUEST_LAST_PLAYED_KEY = 'mello:lastPlayed:guest';

export function artworkUrl(track: Pick<Track, 'uuid' | 'art_hash'>, variant: 'thumb' | 'cover' = 'thumb'): string {
    return `/api/tracks/${track.uuid}/artwork?size=${variant}&v=${encodeURIComponent(track.art_hash)}`;
}

export function playlistArtworkUrl(
    playlist: Pick<Playlist, 'uuid' | 'art_hash'>,
    variant: 'thumb' | 'cover' = 'thumb',
): string {
    return `/playlists/${playlist.uuid}/artwork?size=${variant}&v=${encodeURIComponent(playlist.art_hash || '1')}`;
}

export function formatDuration(seconds: number): string {
    const safe = Math.max(0, Math.floor(seconds));
    const mins = Math.floor(safe / 60);
    const secs = safe % 60;
    return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function formatBytes(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
