import { useAuth } from '../hooks/useAuth';
import { useChunkedPlayer } from '../hooks/useChunkedPlayer';
import { formatDuration } from '../types/music';
import { AlbumArt } from './AlbumArt';
import { PauseIcon, PlayIcon } from './Icons';

export function QueueSidebar() {
    const { isAuthenticated, canAny } = useAuth();
    const { currentTrack, queue, isPlaying, playTrack, togglePlayPause, removeFromQueue } = useChunkedPlayer();

    if (!isAuthenticated || canAny('admin.access', 'stream_lab.view') || !currentTrack) {
        return null;
    }

    const currentIdx = queue.findIndex((t) => t.uuid === currentTrack.uuid);
    const upNext = currentIdx >= 0 ? queue.slice(currentIdx + 1) : queue.filter((t) => t.uuid !== currentTrack.uuid);

    return (
        <aside
            aria-label="Up Next Queue"
            className="flex w-full shrink-0 flex-col border-t border-black/[0.05] bg-rose-50/85 text-zinc-900 backdrop-blur-xl transition-colors lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-80 lg:self-start lg:overflow-hidden lg:border-t-0 lg:border-l lg:pb-24 xl:w-96 dark:border-white/[0.06] dark:bg-[#050507]/95 dark:text-zinc-100"
        >
            <div className="flex items-center justify-between px-4 py-3.5">
                <div>
                    <div className="text-xs font-semibold tracking-wide text-zinc-950 dark:text-white">Queue</div>
                    <div className="text-[11px] text-red-600/85 dark:text-red-400/85">
                        Auto-queued from your recommendations
                    </div>
                </div>
                <span className="rounded-full bg-red-600/12 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-red-600 dark:bg-red-500/15 dark:text-red-300">
                    {upNext.length} up next
                </span>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 pt-1">
                <div className="space-y-1.5">
                    <div className="px-1 text-[10px] font-semibold tracking-wider text-red-600 uppercase dark:text-red-400">
                        Now Playing
                    </div>
                    <div className="flex items-center gap-3 rounded-2xl bg-white/90 p-2.5 shadow-xs dark:bg-red-950/25">
                        <button
                            type="button"
                            onClick={togglePlayPause}
                            className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl"
                        >
                            <AlbumArt track={currentTrack} variant="thumb" className="h-full w-full" />
                            <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-red-400">
                                {isPlaying ? (
                                    <PauseIcon className="h-4 w-4 drop-shadow-[0_0_4px_rgba(239,68,68,0.65)]" />
                                ) : (
                                    <PlayIcon className="ml-0.5 h-4 w-4 drop-shadow-[0_0_4px_rgba(239,68,68,0.65)]" />
                                )}
                            </span>
                        </button>
                        <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                                {currentTrack.title}
                            </div>
                            <div className="truncate text-[11px] text-red-600/85 dark:text-red-300/80">
                                {currentTrack.artist} · {currentTrack.genre}
                            </div>
                        </div>
                        <span className="font-mono text-[10px] text-red-600/80 dark:text-red-300/70">
                            {formatDuration(currentTrack.duration_seconds)}
                        </span>
                    </div>
                </div>

                <div className="space-y-1.5">
                    <div className="px-1 text-[10px] font-semibold tracking-wider text-red-600/80 uppercase dark:text-red-400/75">
                        Next Recommended Tracks
                    </div>
                    {upNext.length === 0 ? (
                        <p className="px-1 py-3 text-xs text-zinc-600 dark:text-zinc-500">
                            Finding the next recommended tracks for you...
                        </p>
                    ) : (
                        <div className="space-y-1.5">
                            {upNext.map((track, idx) => (
                                <div
                                    key={track.uuid}
                                    className="group flex items-center gap-2.5 rounded-xl bg-white/75 p-2 transition hover:bg-white dark:bg-white/[0.03] dark:hover:bg-red-950/30"
                                >
                                    <span className="w-4 text-center font-mono text-[10px] text-zinc-500 dark:text-zinc-500">
                                        {idx + 1}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => playTrack(track)}
                                        className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                                    >
                                        <AlbumArt
                                            track={track}
                                            variant="thumb"
                                            className="h-9 w-9 shrink-0 rounded-lg"
                                        />
                                        <div className="min-w-0 flex-1">
                                            <div className="truncate text-xs font-medium text-zinc-950 group-hover:text-red-600 dark:text-zinc-100 dark:group-hover:text-red-300">
                                                {track.title}
                                            </div>
                                            <div className="truncate text-[11px] text-red-600/80 dark:text-zinc-400">
                                                {track.artist} · {track.genre}
                                            </div>
                                        </div>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => removeFromQueue(track.uuid)}
                                        aria-label={`Remove ${track.title} from queue`}
                                        className="rounded-md px-1.5 py-0.5 text-xs text-zinc-500 opacity-0 transition group-hover:opacity-100 hover:bg-red-100 hover:text-red-600 dark:text-zinc-500 dark:hover:bg-red-500/20 dark:hover:text-red-200"
                                    >
                                        ×
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </aside>
    );
}
