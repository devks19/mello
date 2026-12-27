import { useState } from 'react';
import { playlistArtworkUrl } from '../types/music';
import type { Playlist } from '../types/music';
import { AlbumArt } from './AlbumArt';

interface PlaylistArtProps {
    playlist: Pick<Playlist, 'uuid' | 'name' | 'art_hash' | 'art_path' | 'tracks'>;
    variant?: 'thumb' | 'cover';
    allowMosaic?: boolean;
    className?: string;
    imageClassName?: string;
    priority?: boolean;
}

export function PlaylistArt({
    playlist,
    variant = 'cover',
    allowMosaic = false,
    className = '',
    imageClassName = '',
    priority = false,
}: PlaylistArtProps) {
    const [loaded, setLoaded] = useState(false);
    const listTracks = playlist.tracks ?? [];
    const mosaicTracks = listTracks.slice(0, 4);
    const px = variant === 'thumb' ? 96 : 400;

    if (playlist.art_path) {
        return (
            <div className={`relative overflow-hidden bg-zinc-200 dark:bg-zinc-900 ${className}`}>
                <img
                    src={playlistArtworkUrl(playlist, variant)}
                    alt={`${playlist.name} cover art`}
                    width={px}
                    height={px}
                    loading={priority ? 'eager' : 'lazy'}
                    decoding="async"
                    onLoad={() => setLoaded(true)}
                    className={`h-full w-full object-cover transition-opacity duration-300 ${
                        loaded ? 'opacity-100' : 'opacity-0'
                    } ${imageClassName}`}
                />
            </div>
        );
    }

    if (allowMosaic && mosaicTracks.length >= 4) {
        return (
            <div className={`grid grid-cols-2 grid-rows-2 overflow-hidden ${className} ${imageClassName}`}>
                {mosaicTracks.map((t) => (
                    <AlbumArt key={t.uuid} track={t} variant="thumb" className="h-full w-full rounded-none" />
                ))}
            </div>
        );
    }

    if (listTracks[0]) {
        return (
            <AlbumArt
                track={listTracks[0]}
                variant={variant}
                priority={priority}
                className={`${className} ${imageClassName}`}
            />
        );
    }

    return (
        <div
            className={`relative flex items-center justify-center overflow-hidden bg-gradient-to-br from-emerald-500/25 via-cyan-500/15 to-zinc-900 text-zinc-400 ${className}`}
        >
            <img
                src={playlistArtworkUrl(playlist, variant)}
                alt={`${playlist.name} cover art`}
                width={px}
                height={px}
                loading={priority ? 'eager' : 'lazy'}
                decoding="async"
                onLoad={() => setLoaded(true)}
                className={`h-full w-full object-cover transition-opacity duration-300 ${
                    loaded ? 'opacity-100' : 'opacity-0'
                } ${imageClassName}`}
            />
        </div>
    );
}
