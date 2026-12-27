import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth } from '../hooks/useAuth';
import { useChunkedPlayer } from '../hooks/useChunkedPlayer';
import { useRecommendations } from '../hooks/useRecommendations';
import { formatBytes, formatDuration } from '../types/music';
import { AlbumArt } from './AlbumArt';
import { PauseIcon, PlayIcon, SkipNextIcon, SkipPrevIcon, VolumeIcon, VolumeMutedIcon } from './Icons';

function ShortcutHint({ label, shortcut, children }: { label: string; shortcut: string; children: ReactNode }) {
    return (
        <div className="group/hint relative inline-flex items-center justify-center">
            {children}
            <span
                role="tooltip"
                className="pointer-events-none absolute bottom-full left-1/2 z-50 mb-2.5 flex -translate-x-1/2 translate-y-1 items-center gap-1.5 rounded-lg border border-zinc-200/80 bg-zinc-900/95 px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-white opacity-0 shadow-xl backdrop-blur-md transition-all duration-150 group-hover/hint:translate-y-0 group-hover/hint:opacity-100 dark:border-white/15 dark:bg-zinc-900/95"
            >
                <span>{label}</span>
                <kbd className="rounded border border-red-500/30 bg-red-500/10 px-1.5 py-0.5 font-mono text-[10px] text-red-400">
                    {shortcut}
                </kbd>
            </span>
        </div>
    );
}

function WaterWaveLayer({ active, idSuffix }: { active: boolean; idSuffix: string }) {
    return (
        <div className="pointer-events-none absolute inset-0 overflow-hidden">
            <svg
                aria-hidden="true"
                viewBox="0 0 240 24"
                preserveAspectRatio="none"
                className={`absolute inset-y-0 left-0 h-full w-[200%] drop-shadow-[0_0_3px_rgba(239,68,68,0.45)] ${
                    active ? 'animate-mello-wave' : ''
                }`}
            >
                <defs>
                    <linearGradient id={`mello-water-${idSuffix}`} x1="0%" y1="0%" x2="100%" y2="0%">
                        <stop offset="0%" stopColor="#dc2626" />
                        <stop offset="50%" stopColor="#ef4444" />
                        <stop offset="100%" stopColor="#f43f5e" />
                    </linearGradient>
                </defs>
                <path
                    d="M0 9 Q 15 2, 30 9 T 60 9 T 90 9 T 120 9 T 150 9 T 180 9 T 210 9 T 240 9 V 24 H 0 Z"
                    fill={`url(#mello-water-${idSuffix})`}
                />
                <path
                    d="M0 9 Q 15 2, 30 9 T 60 9 T 90 9 T 120 9 T 150 9 T 180 9 T 210 9 T 240 9"
                    fill="none"
                    stroke="rgba(254, 202, 202, 0.95)"
                    strokeWidth="1.5"
                />
            </svg>
            <svg
                aria-hidden="true"
                viewBox="0 0 240 24"
                preserveAspectRatio="none"
                className={`absolute inset-y-0 left-0 h-full w-[200%] opacity-75 ${
                    active ? 'animate-mello-wave-slow' : ''
                }`}
            >
                <path
                    d="M0 13 Q 20 19, 40 13 T 80 13 T 120 13 T 160 13 T 200 13 T 240 13 V 24 H 0 Z"
                    fill="rgba(239, 68, 68, 0.55)"
                />
            </svg>
        </div>
    );
}

function PlayerBarRecommendationActions() {
    const { isAuthenticated } = useAuth();
    const { currentTrack } = useChunkedPlayer();
    const { likedUuids, savedUuids, toggleLike, toggleSave } = useRecommendations();

    if (!currentTrack || !isAuthenticated) return null;
    const isLiked = likedUuids.has(currentTrack.uuid);
    const isSaved = savedUuids.has(currentTrack.uuid);

    return (
        <div className="flex items-center gap-1">
            <button
                type="button"
                onClick={() => void toggleLike(currentTrack)}
                title={isLiked ? 'Unlike track' : 'Like track'}
                className={`rounded-xl px-2.5 py-1.5 text-xs transition ${
                    isLiked ? 'bg-red-500/20 text-red-400' : 'text-red-300/70 hover:bg-red-500/10 hover:text-red-300'
                }`}
            >
                {isLiked ? '♥' : '♡'}
            </button>
            <button
                type="button"
                onClick={() => void toggleSave(currentTrack)}
                title={isSaved ? 'Remove from saved' : 'Save track'}
                className={`rounded-xl px-2.5 py-1.5 text-xs transition ${
                    isSaved ? 'bg-red-500/20 text-red-400' : 'text-red-300/70 hover:bg-red-500/10 hover:text-red-300'
                }`}
            >
                {isSaved ? '★' : '☆'}
            </button>
        </div>
    );
}

export function PlayerBar() {
    const { can } = useAuth();
    const showChunkStats = can('admin.access');
    const {
        currentTrack,
        isPlaying,
        isBuffering,
        currentTime,
        duration,
        volume,
        muted,
        chunkStates,
        currentChunkIndex,
        bytesLoaded,
        togglePlayPause,
        playNext,
        playPrevious,
        seekTo,
        setVolume,
        toggleMute,
    } = useChunkedPlayer();

    const [scrubTime, setScrubTime] = useState<number | null>(null);
    const scrubberRef = useRef<HTMLDivElement | null>(null);

    const latestActionsRef = useRef({
        hasTrack: false,
        currentTime: 0,
        togglePlayPause,
        playNext,
        playPrevious,
        seekTo,
        toggleMute,
    });
    latestActionsRef.current = {
        hasTrack: Boolean(currentTrack),
        currentTime,
        togglePlayPause,
        playNext,
        playPrevious,
        seekTo,
        toggleMute,
    };

    // Global keyboard playback shortcuts (Space / K = Play-Pause, P / Shift+Left = Prev, N / Shift+Right = Next, M = Mute, Arrows = Seek 5s).
    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.ctrlKey || e.metaKey || e.altKey) return;
            const target = e.target as HTMLElement | null;
            if (
                target &&
                (target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.isContentEditable)
            ) {
                return;
            }
            const ctx = latestActionsRef.current;
            if (!ctx.hasTrack) return;

            if (e.code === 'Space' || e.code === 'KeyK') {
                e.preventDefault();
                ctx.togglePlayPause();
            } else if (e.code === 'KeyN' || (e.shiftKey && e.code === 'ArrowRight')) {
                e.preventDefault();
                ctx.playNext();
            } else if (e.code === 'KeyP' || (e.shiftKey && e.code === 'ArrowLeft')) {
                e.preventDefault();
                ctx.playPrevious();
            } else if (e.code === 'KeyM') {
                e.preventDefault();
                ctx.toggleMute();
            } else if (e.code === 'ArrowRight' && !target?.getAttribute('role')) {
                e.preventDefault();
                ctx.seekTo(ctx.currentTime + 5);
            } else if (e.code === 'ArrowLeft' && !target?.getAttribute('role')) {
                e.preventDefault();
                ctx.seekTo(ctx.currentTime - 5);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    if (!currentTrack) {
        return (
            <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-[#050507]/95 px-6 py-3.5 text-zinc-100 shadow-[0_-4px_12px_rgba(0,0,0,0.35)] backdrop-blur-2xl">
                <div className="mx-auto flex max-w-screen-2xl items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 text-sm text-zinc-400">
                        <span className="flex h-10 w-10 items-center justify-center rounded-full border border-red-500/60 bg-black text-red-400 shadow-[0_0_8px_rgba(239,68,68,0.2)]">
                            <PlayIcon className="ml-0.5 h-4 w-4 drop-shadow-[0_0_3px_rgba(239,68,68,0.5)]" />
                        </span>
                        <div>
                            <div className="font-semibold text-white">Select any track to stream</div>
                            <div className="text-xs text-red-400/80">
                                {showChunkStats
                                    ? 'Audio loads progressively in buffer-timed HTTP 206 chunks — switch songs anytime.'
                                    : 'Minimalist liquid audio ready — click any song to begin.'}
                            </div>
                        </div>
                    </div>
                    <div className="hidden items-center gap-2 text-[11px] text-zinc-500 md:flex">
                        <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-red-400">
                            Space
                        </kbd>
                        <span>Play/Pause</span>
                        <span className="text-zinc-600">·</span>
                        <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-red-400">
                            P
                        </kbd>
                        <span>/</span>
                        <kbd className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] text-red-400">
                            N
                        </kbd>
                        <span>Prev/Next</span>
                    </div>
                </div>
            </footer>
        );
    }

    const displayTime = scrubTime ?? currentTime;
    const totalChunks = Math.max(1, chunkStates.length);
    const loadedChunks = chunkStates.filter((s) => s === 'buffered' || s === 'playing').length;
    const progressPct = duration > 0 ? Math.min(100, (displayTime / duration) * 100) : 0;
    const effectiveVolume = muted ? 0 : volume;
    const volumePct = Math.round(effectiveVolume * 100);

    const clientXToSeconds = (clientX: number) => {
        const el = scrubberRef.current;
        if (!el || duration <= 0) return 0;
        const rect = el.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
        return ratio * duration;
    };

    return (
        <footer className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[0.07] bg-[#050507]/95 px-4 py-2.5 text-zinc-100 shadow-[0_-4px_12px_rgba(0,0,0,0.35)] backdrop-blur-2xl sm:px-6">
            <div className="mx-auto grid max-w-screen-2xl grid-cols-1 items-center gap-2.5 md:grid-cols-[minmax(0,1fr)_minmax(280px,32rem)_minmax(0,1fr)] md:gap-5">
                {/* Track Info (Left) */}
                <div className="flex min-w-0 items-center gap-3 md:justify-self-start">
                    <div className="relative shrink-0">
                        <AlbumArt track={currentTrack} variant="thumb" priority className="h-11 w-11 rounded-xl" />
                        {isPlaying && (
                            <span className="absolute -right-1 -bottom-1 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-red-500 ring-2 ring-[#050507]">
                                <span className="h-1.5 w-1.5 animate-ping rounded-full bg-white" />
                            </span>
                        )}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold text-white">{currentTrack.title}</div>
                        <div className="truncate text-xs text-red-400/90">
                            {currentTrack.artist} · {currentTrack.genre}
                        </div>
                    </div>
                </div>

                {/* Transport & Neon Watery Seek Wave (Centered) */}
                <div className="flex w-full flex-col items-center gap-1 md:justify-self-center">
                    <div className="flex items-center justify-center gap-3">
                        <ShortcutHint label="Previous" shortcut="P">
                            <button
                                type="button"
                                onClick={playPrevious}
                                aria-label="Previous track (Shortcut: P)"
                                className="rounded-xl p-1.5 text-red-400/80 transition hover:bg-red-500/10 hover:text-red-400 hover:drop-shadow-[0_0_4px_rgba(239,68,68,0.5)] active:scale-95"
                            >
                                <SkipPrevIcon className="h-4 w-4" />
                            </button>
                        </ShortcutHint>

                        <ShortcutHint label={isPlaying ? 'Pause' : 'Play'} shortcut="Space">
                            <button
                                type="button"
                                onClick={togglePlayPause}
                                aria-label={isPlaying ? 'Pause (Shortcut: Space)' : 'Play (Shortcut: Space)'}
                                className="flex h-9 w-9 items-center justify-center rounded-full border border-red-500/80 bg-black text-red-400 shadow-[0_0_8px_rgba(239,68,68,0.25)] transition hover:scale-105 hover:border-red-400 hover:text-red-300 hover:shadow-[0_0_12px_rgba(239,68,68,0.45)] active:scale-95"
                            >
                                {isPlaying ? (
                                    <PauseIcon className="h-4 w-4 drop-shadow-[0_0_3px_rgba(239,68,68,0.5)]" />
                                ) : (
                                    <PlayIcon className="ml-0.5 h-4 w-4 drop-shadow-[0_0_3px_rgba(239,68,68,0.5)]" />
                                )}
                            </button>
                        </ShortcutHint>

                        <ShortcutHint label="Next" shortcut="N">
                            <button
                                type="button"
                                onClick={playNext}
                                aria-label="Next track (Shortcut: N)"
                                className="rounded-xl p-1.5 text-red-400/80 transition hover:bg-red-500/10 hover:text-red-400 hover:drop-shadow-[0_0_4px_rgba(239,68,68,0.5)] active:scale-95"
                            >
                                <SkipNextIcon className="h-4 w-4" />
                            </button>
                        </ShortcutHint>
                    </div>

                    {/* Neon Watery Seek Wave Bar */}
                    <div className="flex w-full items-center gap-2.5 font-mono text-[11px] text-red-300/80 tabular-nums">
                        <span className="w-10 shrink-0 text-right">{formatDuration(displayTime)}</span>

                        <div
                            ref={scrubberRef}
                            role="slider"
                            aria-label="Seek audio position (Left/Right arrows seek 5s)"
                            aria-valuemin={0}
                            aria-valuemax={duration}
                            aria-valuenow={Math.floor(displayTime)}
                            tabIndex={0}
                            onPointerDown={(e) => {
                                e.currentTarget.setPointerCapture(e.pointerId);
                                setScrubTime(clientXToSeconds(e.clientX));
                            }}
                            onPointerMove={(e) => {
                                if (scrubTime === null) return;
                                setScrubTime(clientXToSeconds(e.clientX));
                            }}
                            onPointerUp={(e) => {
                                if (scrubTime === null) return;
                                const target = clientXToSeconds(e.clientX);
                                setScrubTime(null);
                                if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                                    e.currentTarget.releasePointerCapture(e.pointerId);
                                }
                                seekTo(target);
                            }}
                            onPointerCancel={() => setScrubTime(null)}
                            onKeyDown={(e) => {
                                if (e.key === 'ArrowRight') seekTo(currentTime + 5);
                                if (e.key === 'ArrowLeft') seekTo(currentTime - 5);
                            }}
                            className="group/wave relative flex h-3.5 flex-1 touch-none cursor-pointer items-center overflow-hidden rounded-full bg-white/[0.08] transition-[height] duration-150 select-none hover:h-4"
                        >
                            {showChunkStats && totalChunks > 0 && (
                                <div className="pointer-events-none absolute inset-0 flex">
                                    {chunkStates.map((st, idx) => (
                                        <span
                                            key={idx}
                                            className={`h-full flex-1 ${
                                                st === 'playing' || st === 'buffered'
                                                    ? 'bg-red-500/20'
                                                    : st === 'fetching'
                                                      ? 'bg-rose-400/40'
                                                      : ''
                                            }`}
                                        />
                                    ))}
                                </div>
                            )}

                            {/* Aesthetic flowing neon liquid progress */}
                            <div
                                className="pointer-events-none relative h-full overflow-hidden rounded-full bg-gradient-to-r from-red-700/75 via-red-500/85 to-rose-500/90 shadow-[0_0_6px_rgba(239,68,68,0.4)] transition-[width] duration-75"
                                style={{ width: `${progressPct}%` }}
                            >
                                <WaterWaveLayer active={isPlaying} idSuffix="seek" />
                            </div>
                        </div>

                        <span className="w-10 shrink-0 text-left">{formatDuration(duration)}</span>
                    </div>
                </div>

                {/* Actions, Chunk Badge & Neon Watery Volume Control (Right) */}
                <div className="flex items-center justify-between gap-2.5 md:justify-end md:justify-self-end">
                    <PlayerBarRecommendationActions />

                    {showChunkStats ? (
                        <span
                            title={`${loadedChunks}/${totalChunks} chunks buffered`}
                            className="hidden shrink-0 rounded-full bg-red-500/15 px-2.5 py-0.5 font-mono text-[11px] whitespace-nowrap text-red-300 xl:inline-flex"
                        >
                            {isBuffering
                                ? 'Buffering...'
                                : `Chunk ${currentChunkIndex + 1}/${totalChunks} · ${formatBytes(bytesLoaded)}`}
                        </span>
                    ) : (
                        isBuffering && (
                            <span className="hidden shrink-0 rounded-full bg-red-500/15 px-2.5 py-0.5 text-[11px] whitespace-nowrap text-red-300 lg:inline-flex">
                                Buffering...
                            </span>
                        )
                    )}

                    <div className="flex shrink-0 items-center gap-2">
                        <ShortcutHint label={muted ? 'Unmute' : 'Mute'} shortcut="M">
                            <button
                                type="button"
                                onClick={toggleMute}
                                aria-label={muted ? 'Unmute (Shortcut: M)' : 'Mute (Shortcut: M)'}
                                className="rounded-xl p-1.5 text-red-400 transition hover:bg-red-500/10 hover:text-red-300"
                            >
                                {muted || volume === 0 ? (
                                    <VolumeMutedIcon className="h-4 w-4 text-rose-400 drop-shadow-[0_0_3px_rgba(244,63,94,0.45)]" />
                                ) : (
                                    <VolumeIcon className="h-4 w-4 text-red-400 drop-shadow-[0_0_3px_rgba(239,68,68,0.45)]" />
                                )}
                            </button>
                        </ShortcutHint>

                        <ShortcutHint label={`Volume ${volumePct}%`} shortcut="Drag">
                            <div className="group/vol relative flex h-3.5 w-24 items-center overflow-hidden rounded-full bg-white/[0.08] sm:w-28">
                                <div
                                    className="pointer-events-none relative h-full overflow-hidden rounded-full bg-gradient-to-r from-red-700/75 via-red-500/85 to-rose-500/90 shadow-[0_0_6px_rgba(239,68,68,0.4)] transition-[width] duration-75"
                                    style={{ width: `${volumePct}%` }}
                                >
                                    <WaterWaveLayer active={effectiveVolume > 0} idSuffix="vol" />
                                </div>
                                <input
                                    type="range"
                                    min={0}
                                    max={1}
                                    step={0.02}
                                    value={effectiveVolume}
                                    onChange={(e) => setVolume(Number(e.target.value))}
                                    aria-label="Volume"
                                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                                />
                            </div>
                        </ShortcutHint>
                    </div>
                </div>
            </div>
        </footer>
    );
}
