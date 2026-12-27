import { useState } from 'react';
import { readXSRFToken, useAuth } from '../hooks/useAuth';
import { useChunkedPlayer } from '../hooks/useChunkedPlayer';
import { artworkUrl, formatBytes } from '../types/music';
import type { ArtworkProbeResult, ChunkState, Track } from '../types/music';

interface StreamInspectorProps {
    tracks: Track[];
}

export function StreamInspector({ tracks }: StreamInspectorProps) {
    const {
        currentTrack,
        chunkStates,
        currentChunkIndex,
        bytesLoaded,
        chunkEvents,
        clearChunkLog,
        inspectorOpen,
        setInspectorOpen,
        seekToChunk,
    } = useChunkedPlayer();

    const { canAny } = useAuth();
    const canPrewarm = canAny('artwork.prewarm', 'stream_lab.view');

    const [activeTab, setActiveTab] = useState<'chunks' | 'artwork'>('chunks');
    const [prewarmResult, setPrewarmResult] = useState<{
        hits: number;
        generated: number;
        total_variants: number;
    } | null>(null);
    const [prewarming, setPrewarming] = useState(false);
    const [probes, setProbes] = useState<ArtworkProbeResult[]>([]);
    const [probing, setProbing] = useState(false);

    if (!inspectorOpen) return null;

    const totalSize = currentTrack?.file_size ?? 0;
    const loadedPct = totalSize > 0 ? Math.min(100, Math.round((bytesLoaded / totalSize) * 100)) : 0;
    const chunkSize = currentTrack?.chunk_size ?? 65536;
    const bufferedCount = chunkStates.filter((s) => s === 'buffered' || s === 'playing').length;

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
                setPrewarmResult(json);
            }
        } finally {
            setPrewarming(false);
        }
    };

    const probeTrackArtwork = async (track: Track) => {
        setProbing(true);
        try {
            const results: ArtworkProbeResult[] = [];
            for (const variant of ['thumb', 'cover'] as const) {
                const start = performance.now();
                const res = await fetch(artworkUrl(track, variant), { cache: 'no-store' });
                const blob = await res.blob();
                results.push({
                    trackId: track.id,
                    trackTitle: track.title,
                    variant,
                    httpStatus: res.status,
                    cacheStatus: res.headers.get('X-Artwork-Cache') ?? 'UNKNOWN',
                    etag: res.headers.get('ETag') ?? '',
                    dimensions: res.headers.get('X-Artwork-Dimensions') ?? '',
                    bytes: blob.size,
                    cacheControl: res.headers.get('Cache-Control') ?? '',
                    durationMs: Math.round(performance.now() - start),
                });
            }
            setProbes(results);
        } finally {
            setProbing(false);
        }
    };

    const targetTrack = currentTrack ?? tracks[0];

    return (
        <aside className="flex w-full shrink-0 flex-col border-t border-black/[0.05] bg-rose-50/85 text-zinc-900 backdrop-blur-xl transition-colors lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-96 lg:self-start lg:overflow-hidden lg:border-t-0 lg:border-l lg:pb-24 dark:border-white/[0.06] dark:bg-[#050507]/95 dark:text-zinc-100">
            <div className="flex items-center justify-between px-4 py-3.5">
                <div className="flex items-center gap-2">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-red-600 dark:bg-red-500" />
                    <span className="text-xs font-semibold tracking-wide text-zinc-950 uppercase dark:text-white">
                        Stream &amp; Cache Lab
                    </span>
                </div>
                <button
                    type="button"
                    onClick={() => setInspectorOpen(false)}
                    className="rounded-md px-2 py-1 text-xs text-red-600 hover:bg-red-500/10 dark:text-zinc-400 dark:hover:bg-white/[0.07] dark:hover:text-white"
                >
                    Hide
                </button>
            </div>

            <div className="grid grid-cols-2 gap-1 px-3 pb-2">
                <button
                    type="button"
                    onClick={() => setActiveTab('chunks')}
                    className={`rounded-lg py-1.5 text-xs font-medium transition ${
                        activeTab === 'chunks'
                            ? 'bg-red-600/12 font-semibold text-red-600 dark:bg-red-600/20 dark:text-red-300'
                            : 'text-zinc-700 hover:bg-red-500/[0.08] dark:text-zinc-400 dark:hover:bg-white/[0.05]'
                    }`}
                >
                    Chunk Streaming
                </button>
                <button
                    type="button"
                    onClick={() => setActiveTab('artwork')}
                    className={`rounded-lg py-1.5 text-xs font-medium transition ${
                        activeTab === 'artwork'
                            ? 'bg-red-600/12 font-semibold text-red-600 dark:bg-red-600/20 dark:text-red-300'
                            : 'text-zinc-700 hover:bg-red-500/[0.08] dark:text-zinc-400 dark:hover:bg-white/[0.05]'
                    }`}
                >
                    Artwork Cache
                </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 pt-2 pb-28">
                {activeTab === 'chunks' ? (
                    <>
                        <div className="rounded-xl bg-white/90 p-3.5 shadow-xs dark:bg-white/[0.04]">
                            <div className="flex items-center justify-between">
                                <span className="text-[11px] font-medium text-red-600/85 dark:text-red-400/85">
                                    HTTP 206 Range Delivery
                                </span>
                                <span className="rounded-full bg-red-600/12 px-2 py-0.5 text-[10px] font-semibold text-red-600 dark:bg-red-500/20 dark:text-red-300">
                                    {currentTrack ? `${currentTrack.buffer_seconds || 2}s / chunk · ` : ''}
                                    {formatBytes(chunkSize)}
                                </span>
                            </div>

                            {currentTrack ? (
                                <>
                                    <div className="mt-2 truncate text-sm font-semibold text-zinc-950 dark:text-white">
                                        {currentTrack.title}
                                    </div>
                                    <div className="mt-1 flex items-center justify-between text-xs text-red-600/85 dark:text-zinc-400">
                                        <span>
                                            Transferred:{' '}
                                            <strong className="text-zinc-950 dark:text-zinc-100">
                                                {formatBytes(bytesLoaded)}
                                            </strong>{' '}
                                            / {formatBytes(totalSize)}
                                        </span>
                                        <span className="font-mono text-red-600 dark:text-red-400">{loadedPct}%</span>
                                    </div>
                                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-rose-200/70 dark:bg-red-950/60">
                                        <div
                                            className="h-full rounded-full bg-red-600 transition-all duration-300"
                                            style={{ width: `${loadedPct}%` }}
                                        />
                                    </div>

                                    <div className="mt-3 flex items-center justify-between text-[11px] text-zinc-600 dark:text-zinc-400">
                                        <span>
                                            Chunk Map ({bufferedCount}/{chunkStates.length} loaded)
                                        </span>
                                        <span className="font-mono text-red-600 dark:text-red-300">
                                            #{currentChunkIndex} active
                                        </span>
                                    </div>

                                    <div className="mt-2 grid grid-cols-8 gap-1">
                                        {chunkStates.map((state, idx) => {
                                            const colorMap: Record<ChunkState, string> = {
                                                idle: 'bg-rose-100 text-zinc-700 hover:bg-rose-200 dark:bg-zinc-900 dark:text-zinc-500 dark:hover:bg-zinc-800',
                                                fetching: 'bg-rose-400 text-white animate-pulse',
                                                buffered:
                                                    'bg-red-500/20 text-red-600 dark:bg-red-500/30 dark:text-red-200',
                                                playing: 'bg-red-600 text-white font-bold dark:bg-red-500',
                                            };
                                            return (
                                                <button
                                                    key={idx}
                                                    type="button"
                                                    onClick={() => seekToChunk(idx)}
                                                    title={`Chunk ${idx}: ${state} (click to seek)`}
                                                    className={`flex h-6 items-center justify-center rounded font-mono text-[10px] transition ${colorMap[state]}`}
                                                >
                                                    {idx}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <p className="mt-2.5 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                                        Loads strictly 1 chunk ({currentTrack.buffer_seconds || 2}s) on start, then
                                        fetches the next chunk only when the buffer period runs low. Switch tracks or
                                        pause anytime to abort remaining chunks.
                                    </p>
                                </>
                            ) : (
                                <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                                    Play any track to watch bounded HTTP 206 Partial Content chunks stream on demand.
                                </p>
                            )}
                        </div>

                        <div>
                            <div className="mb-2 flex items-center justify-between">
                                <span className="text-xs font-medium text-zinc-950 dark:text-zinc-200">
                                    Live Chunk Telemetry
                                </span>
                                {chunkEvents.length > 0 && (
                                    <button
                                        type="button"
                                        onClick={clearChunkLog}
                                        className="text-[11px] text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
                                    >
                                        Clear
                                    </button>
                                )}
                            </div>

                            <div className="space-y-1.5">
                                {chunkEvents.length === 0 ? (
                                    <div className="rounded-xl bg-white/75 p-4 text-center text-xs text-zinc-600 dark:bg-white/[0.03] dark:text-zinc-500">
                                        No chunk requests yet.
                                    </div>
                                ) : (
                                    chunkEvents.map((evt) => (
                                        <div
                                            key={evt.id}
                                            className="rounded-lg bg-white/90 px-2.5 py-2 text-[11px] shadow-2xs dark:bg-white/[0.04]"
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                                                    {evt.trackTitle} · Chunk {evt.chunkIndex}/{evt.chunkTotal - 1}
                                                </span>
                                                {evt.aborted ? (
                                                    <span className="shrink-0 rounded bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] text-rose-700 dark:bg-rose-500/20 dark:text-rose-300">
                                                        ABORTED
                                                    </span>
                                                ) : (
                                                    <span className="shrink-0 rounded bg-red-600/15 px-1.5 py-0.5 font-mono text-[10px] text-red-700 dark:bg-red-500/20 dark:text-red-300">
                                                        {evt.status}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="mt-1 flex items-center justify-between font-mono text-[10px] text-zinc-500">
                                                <span>{evt.range}</span>
                                                <span>
                                                    {evt.aborted
                                                        ? `${evt.durationMs}ms`
                                                        : `${formatBytes(evt.bytes)} · ${evt.durationMs}ms`}
                                                </span>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </>
                ) : (
                    <div className="space-y-4">
                        <div className="rounded-xl bg-white/90 p-3.5 shadow-xs dark:bg-white/[0.04]">
                            <h3 className="text-xs font-semibold text-zinc-950 dark:text-white">
                                Optimized Cached Album Arts
                            </h3>
                            <p className="mt-1 text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                                Album covers are served in sized variants (<code>96x96</code> thumbnails for lists,{' '}
                                <code>400x400</code> covers for hero cards), cached in Laravel&apos;s server cache with{' '}
                                <code>ETag</code> &amp; immutable <code>Cache-Control</code> headers.
                            </p>

                            <div className="mt-3 flex flex-wrap gap-2">
                                {canPrewarm && (
                                    <button
                                        type="button"
                                        disabled={prewarming}
                                        onClick={() => void runPrewarm()}
                                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500 disabled:opacity-50"
                                    >
                                        {prewarming ? 'Warming...' : 'Pre-warm All (Go Workers)'}
                                    </button>
                                )}
                                {targetTrack && (
                                    <button
                                        type="button"
                                        disabled={probing}
                                        onClick={() => void probeTrackArtwork(targetTrack)}
                                        className="rounded-lg bg-rose-100/80 px-3 py-1.5 text-xs font-medium text-zinc-900 transition hover:bg-rose-200/80 disabled:opacity-50 dark:bg-white/[0.08] dark:text-red-200 dark:hover:bg-white/[0.14]"
                                    >
                                        {probing ? 'Probing...' : `Probe "${targetTrack.title}"`}
                                    </button>
                                )}
                            </div>

                            {prewarmResult && (
                                <div className="mt-3 rounded-lg bg-red-500/10 p-2.5 text-[11px] text-red-700 dark:text-red-200">
                                    Warmed {prewarmResult.total_variants} variants concurrently:{' '}
                                    <strong>{prewarmResult.hits}</strong> cache hits,{' '}
                                    <strong>{prewarmResult.generated}</strong> generated.
                                </div>
                            )}
                        </div>

                        {probes.length > 0 && (
                            <div className="space-y-2">
                                <div className="text-xs font-medium text-zinc-950 dark:text-zinc-200">
                                    Variant Comparison
                                </div>
                                {probes.map((probe) => (
                                    <div
                                        key={probe.variant}
                                        className="rounded-xl bg-white/90 p-3 text-[11px] shadow-2xs dark:bg-white/[0.04]"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="font-semibold text-zinc-900 uppercase dark:text-white">
                                                {probe.variant} ({probe.dimensions})
                                            </span>
                                            <span
                                                className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                                                    probe.cacheStatus === 'HIT'
                                                        ? 'bg-red-600/15 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                                                        : 'bg-rose-500/15 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300'
                                                }`}
                                            >
                                                X-Artwork-Cache: {probe.cacheStatus}
                                            </span>
                                        </div>
                                        <div className="mt-1.5 space-y-0.5 font-mono text-[10px] text-zinc-500 dark:text-zinc-400">
                                            <div>
                                                Payload:{' '}
                                                <span className="text-zinc-900 dark:text-zinc-200">
                                                    {formatBytes(probe.bytes)}
                                                </span>{' '}
                                                · {probe.durationMs}ms · HTTP {probe.httpStatus}
                                            </div>
                                            <div className="truncate">ETag: {probe.etag}</div>
                                            <div className="truncate">Cache-Control: {probe.cacheControl}</div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </aside>
    );
}
