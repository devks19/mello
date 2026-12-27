import { Link } from '@inertiajs/react';
import type { Playlist, Track } from '../types/music';
import { PlayIcon } from './Icons';
import { PlaylistArt } from './PlaylistArt';

interface ForYouPlaylistCardProps {
    playlist: Playlist;
    canStream: boolean;
    onPlay: (track: Track, queue: Track[]) => void;
}

export function ForYouPlaylistCard({ playlist, canStream, onPlay }: ForYouPlaylistCardProps) {
    const listTracks = playlist.tracks ?? [];
    const count = playlist.tracks_count ?? listTracks.length;
    const coverTrack = listTracks[0];
    const accent = coverTrack?.accent_color || '#10b981';

    return (
        <Link
            href={`/playlists/${playlist.uuid}`}
            className="group relative block aspect-square overflow-hidden rounded-2xl bg-rose-100/70 shadow-xs transition-all duration-300 hover:-translate-y-1 hover:shadow-lg dark:bg-[#120407] dark:hover:shadow-red-600/20"
        >
            <PlaylistArt
                playlist={playlist}
                variant="cover"
                allowMosaic
                className="h-full w-full rounded-none"
                imageClassName="transition-transform duration-500 group-hover:scale-105"
            />

            {/* Ambient radial glow + editorial gradient scrim */}
            <div
                className="pointer-events-none absolute inset-0 opacity-45 mix-blend-screen transition-opacity duration-300 group-hover:opacity-75"
                style={{
                    background: `radial-gradient(circle at 18% 18%, ${accent}66, transparent 58%)`,
                }}
            />
            <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-zinc-950/95 via-zinc-950/45 to-zinc-950/20" />

            {/* Subtle top accent border sheen */}
            <div
                className="pointer-events-none absolute inset-x-0 top-0 h-0.5 opacity-75 transition-opacity group-hover:opacity-100"
                style={{ backgroundColor: accent }}
            />

            {/* Top bar: For You pill + floating play button */}
            <div className="absolute inset-x-3 top-3 flex items-center justify-between gap-2">
                <span className="rounded-full bg-black/55 px-2.5 py-0.5 text-[10px] font-semibold tracking-wider text-rose-300 uppercase backdrop-blur-md">
                    For You
                </span>
                {canStream && listTracks.length > 0 && (
                    <button
                        type="button"
                        aria-label={`Play ${playlist.name}`}
                        onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onPlay(listTracks[0], listTracks);
                        }}
                        className="flex h-9 w-9 translate-y-1 items-center justify-center rounded-full bg-gradient-to-br from-red-500 to-rose-600 text-white opacity-0 shadow-lg shadow-red-600/40 transition-all duration-200 group-hover:translate-y-0 group-hover:opacity-100 hover:scale-105 focus:translate-y-0 focus:opacity-100"
                    >
                        <PlayIcon className="ml-0.5 h-4 w-4" />
                    </button>
                )}
            </div>

            {/* Bottom typography */}
            <div className="absolute inset-x-3.5 bottom-3.5 space-y-1">
                <div className="flex items-center gap-1.5 font-mono text-[10px] text-zinc-300">
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accent }} />
                    <span>
                        {count} {count === 1 ? 'track' : 'tracks'}
                    </span>
                </div>
                <h3 className="line-clamp-2 text-sm leading-snug font-bold text-white transition-colors group-hover:text-rose-300 sm:text-base">
                    {playlist.name}
                </h3>
                {playlist.description && (
                    <p className="line-clamp-1 text-[11px] text-zinc-300/80">{playlist.description}</p>
                )}
            </div>
        </Link>
    );
}
