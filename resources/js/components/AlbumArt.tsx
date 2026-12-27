import { useState } from 'react';
import { artworkUrl } from '../types/music';
import type { Track } from '../types/music';

interface AlbumArtProps {
    track: Pick<Track, 'uuid' | 'title' | 'art_hash' | 'accent_color'>;
    variant?: 'thumb' | 'cover';
    className?: string;
    priority?: boolean;
}

export function AlbumArt({ track, variant = 'thumb', className = '', priority = false }: AlbumArtProps) {
    const [loaded, setLoaded] = useState(false);
    const px = variant === 'thumb' ? 96 : 400;

    return (
        <div
            className={`relative overflow-hidden bg-zinc-200 dark:bg-zinc-900 ${className}`}
            style={{
                background: `radial-gradient(circle at 30% 30%, ${track.accent_color}44, #09090b 80%)`,
            }}
        >
            <img
                src={artworkUrl(track, variant)}
                alt={`${track.title} album art`}
                width={px}
                height={px}
                loading={priority ? 'eager' : 'lazy'}
                decoding="async"
                onLoad={() => setLoaded(true)}
                className={`h-full w-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
            />
        </div>
    );
}
