import { Head } from '@inertiajs/react';
import { useState } from 'react';
import { AdminSettingsLayout } from '../../components/AdminSettingsLayout';
import { AlbumArt } from '../../components/AlbumArt';
import { readXSRFToken, useAuth } from '../../hooks/useAuth';
import MusicShell from '../../layouts/MusicShell';
import type { Playlist, Track } from '../../types/music';

interface Props {
    tracks: Track[];
    playlists: Playlist[];
}

export default function AdminArtwork({ tracks }: Props) {
    const { canAny } = useAuth();
    const canPrewarm = canAny('artwork.prewarm', 'stream_lab.view');
    const [prewarming, setPrewarming] = useState(false);
    const [result, setResult] = useState<{ hits: number; generated: number; total_variants: number } | null>(null);

    const runPrewarm = async () => {
        setPrewarming(true);
        try {
            const res = await fetch('/admin/artwork/prewarm', {
                method: 'POST',
                headers: {
                    Accept: 'application/json',
                    'X-XSRF-TOKEN': readXSRFToken(),
                },
            });
            if (res.ok) {
                const json = (await res.json()) as { hits: number; generated: number; total_variants: number };
                setResult(json);
            }
        } finally {
            setPrewarming(false);
        }
    };

    return (
        <>
            <Head title="Artwork Cache — Admin Settings" />

            <AdminSettingsLayout
                title="Album Art Cache & Variants"
                subtitle="Inspect cover art sources and pre-warm 96x96 thumbnail and 400x400 cover variants across concurrent Go workers."
                sectionTitle="Artwork Cache"
            >
                <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-950/80">
                    <div>
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                            Concurrent Cache Pre-warming
                        </h2>
                        <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-400">
                            Generates and caches both PNG variants for all {tracks.length} tracks with ETag &amp;
                            immutable HTTP caching.
                        </p>
                    </div>
                    {canPrewarm && (
                        <button
                            type="button"
                            disabled={prewarming}
                            onClick={() => void runPrewarm()}
                            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                        >
                            {prewarming ? 'Warming Cache...' : 'Pre-warm All Variants'}
                        </button>
                    )}
                </div>

                {result && (
                    <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-800 dark:text-emerald-200">
                        Processed {result.total_variants} artwork variants concurrently: <strong>{result.hits}</strong>{' '}
                        cache hits, <strong>{result.generated}</strong> generated.
                    </div>
                )}

                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {tracks.map((track) => (
                        <div
                            key={track.id}
                            className="flex items-center gap-3.5 rounded-2xl border border-zinc-200/90 bg-white p-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/70"
                        >
                            <AlbumArt track={track} variant="thumb" className="h-14 w-14 shrink-0 rounded-xl" />
                            <div className="min-w-0 flex-1">
                                <div className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                                    {track.title}
                                </div>
                                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px]">
                                    <span
                                        className={`rounded-full px-2 py-0.5 font-medium ${
                                            track.art_path
                                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                                : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                                        }`}
                                    >
                                        {track.art_path ? 'Uploaded Cover' : 'Procedural Art'}
                                    </span>
                                    <span className="font-mono text-zinc-500">v={track.art_hash}</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </AdminSettingsLayout>
        </>
    );
}

AdminArtwork.layout = MusicShell;
