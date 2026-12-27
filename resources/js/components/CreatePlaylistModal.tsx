import { useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import type { FormEvent } from 'react';
import type { Track } from '../types/music';
import { AlbumArt } from './AlbumArt';
import { CoverArtPicker } from './CoverArtPicker';

interface CreatePlaylistModalProps {
    open: boolean;
    onClose: () => void;
    tracks: Track[];
    initialTrackId?: number | null;
}

export function CreatePlaylistModal({ open, onClose, tracks, initialTrackId = null }: CreatePlaylistModalProps) {
    const { data, setData, post, processing, errors, reset, clearErrors, setError } = useForm<{
        name: string;
        description: string;
        track_ids: number[];
        cover_art: File | null;
    }>({
        name: '',
        description: '',
        track_ids: initialTrackId ? [initialTrackId] : [],
        cover_art: null,
    });

    useEffect(() => {
        if (!open) return;
        setData('track_ids', initialTrackId ? [initialTrackId] : []);
    }, [open, initialTrackId, setData]);

    if (!open) return null;

    const toggleTrack = (id: number) => {
        setData(
            'track_ids',
            data.track_ids.includes(id) ? data.track_ids.filter((item) => item !== id) : [...data.track_ids, id],
        );
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        post('/playlists', {
            forceFormData: data.cover_art !== null,
            onSuccess: () => {
                reset();
                onClose();
            },
        });
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm dark:bg-black/75">
            <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl dark:bg-[#0d0306]">
                <div className="mb-5 flex items-center justify-between">
                    <div>
                        <h2 className="text-lg font-semibold text-zinc-950 dark:text-white">Create Playlist</h2>
                        <p className="text-xs text-red-600/80 dark:text-zinc-400">
                            Organize tracks into a custom streaming queue.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-lg px-2.5 py-1 text-sm text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
                    >
                        Esc
                    </button>
                </div>

                <form onSubmit={submit} className="space-y-4">
                    <div>
                        <label
                            htmlFor="playlist-name"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                            Playlist Name
                        </label>
                        <input
                            id="playlist-name"
                            type="text"
                            value={data.name}
                            onChange={(e) => setData('name', e.target.value)}
                            placeholder="e.g. Late Night Focus"
                            className="w-full rounded-xl border border-red-200 bg-rose-50/40 px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-red-500 focus:outline-none dark:border-red-500/25 dark:bg-red-950/30 dark:text-white dark:placeholder-zinc-500"
                        />
                        {errors.name && <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{errors.name}</p>}
                    </div>

                    <div>
                        <label
                            htmlFor="playlist-description"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                            Description (optional)
                        </label>
                        <textarea
                            id="playlist-description"
                            rows={2}
                            value={data.description}
                            onChange={(e) => setData('description', e.target.value)}
                            placeholder="Mood, tempo, or session notes..."
                            className="w-full rounded-xl border border-red-200 bg-rose-50/40 px-3.5 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-red-500 focus:outline-none dark:border-red-500/25 dark:bg-red-950/30 dark:text-white dark:placeholder-zinc-500"
                        />
                        {errors.description && (
                            <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{errors.description}</p>
                        )}
                    </div>

                    <div>
                        <CoverArtPicker
                            id="playlist-cover-art"
                            file={data.cover_art}
                            error={errors.cover_art}
                            onChange={(file, errMsg) => {
                                clearErrors('cover_art');
                                setData('cover_art', file);
                                if (errMsg) setError('cover_art', errMsg);
                            }}
                        />
                    </div>

                    {tracks.length > 0 && (
                        <div>
                            <div className="mb-1.5 flex items-center justify-between text-xs">
                                <span className="font-medium text-zinc-700 dark:text-zinc-300">Add Initial Tracks</span>
                                <span className="text-zinc-500">{data.track_ids.length} selected</span>
                            </div>
                            <div className="max-h-48 space-y-1.5 overflow-y-auto rounded-xl bg-rose-50/50 p-2 dark:bg-black/40">
                                {tracks.map((track) => {
                                    const checked = data.track_ids.includes(track.id);
                                    return (
                                        <button
                                            key={track.id}
                                            type="button"
                                            onClick={() => toggleTrack(track.id)}
                                            className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-1.5 text-left transition ${
                                                checked
                                                    ? 'bg-red-600/12'
                                                    : 'hover:bg-rose-100/70 dark:hover:bg-red-950/30'
                                            }`}
                                        >
                                            <AlbumArt
                                                track={track}
                                                variant="thumb"
                                                className="h-8 w-8 shrink-0 rounded-md"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <div className="truncate text-xs font-medium text-zinc-900 dark:text-white">
                                                    {track.title}
                                                </div>
                                                <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                                                    {track.artist}
                                                </div>
                                            </div>
                                            <span
                                                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border text-[10px] ${
                                                    checked
                                                        ? 'border-red-600 bg-red-600 text-white'
                                                        : 'border-zinc-400 dark:border-zinc-600'
                                                }`}
                                            >
                                                {checked ? '✓' : ''}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="flex items-center justify-end gap-2 pt-2">
                        <button
                            type="button"
                            onClick={onClose}
                            className="rounded-xl bg-black/[0.05] px-4 py-2 text-xs font-medium text-zinc-800 hover:bg-black/[0.08] dark:bg-white/[0.07] dark:text-zinc-300 dark:hover:bg-white/[0.12]"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-red-600/25 transition hover:bg-red-500 disabled:opacity-50"
                        >
                            {processing ? 'Creating...' : 'Create Playlist'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
