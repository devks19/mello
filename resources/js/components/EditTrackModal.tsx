import { useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Genre, Track } from '../types/music';
import { TagInput } from './TagInput';

interface EditTrackModalProps {
    track: Track | null;
    genres?: Genre[];
    onClose: () => void;
}

const BUFFER_PRESETS = [1, 2, 3, 5, 10];
const ACCENT_PRESETS = ['#10b981', '#06b6d4', '#6366f1', '#f43f5e', '#f59e0b', '#ec4899'];

export function EditTrackModal({ track, genres = [], onClose }: EditTrackModalProps) {
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});

    const { data, setData, patch, processing, errors, clearErrors } = useForm({
        title: track?.title ?? '',
        artist: track?.artist ?? '',
        album: track?.album ?? '',
        genre: track?.genre ?? '',
        tags: (track?.tags ?? []).join(', '),
        bpm: String(track?.bpm ?? 110),
        accent_color: track?.accent_color ?? '#10b981',
        buffer_seconds: track?.buffer_seconds ?? 2,
    });

    useEffect(() => {
        if (!track) return;
        setData({
            title: track.title,
            artist: track.artist,
            album: track.album,
            genre: track.genre,
            tags: (track.tags ?? []).join(', '),
            bpm: String(track.bpm),
            accent_color: track.accent_color,
            buffer_seconds: track.buffer_seconds || 2,
        });
        setClientErrors({});
        clearErrors();
    }, [clearErrors, setData, track]);

    if (!track) return null;

    const mergedErrors: Record<string, string> = { ...errors, ...clientErrors };

    const validateClient = () => {
        const next: Record<string, string> = {};
        if (data.title.trim().length < 2) next.title = 'Title must be at least 2 characters.';
        if (data.artist.trim().length < 2) next.artist = 'Artist must be at least 2 characters.';
        if (data.album.trim().length < 1) next.album = 'Album is required.';
        if (data.genre.trim().length < 2) next.genre = 'Genre must be at least 2 characters.';
        const bpmNum = Number(data.bpm);
        if (!Number.isInteger(bpmNum) || bpmNum < 40 || bpmNum > 240) {
            next.bpm = 'BPM must be a whole number between 40 and 240.';
        }
        if (!/^#[0-9a-fA-F]{6}$/.test(data.accent_color.trim())) {
            next.accent_color = 'Enter a valid 6-digit hex color like #10b981.';
        }
        if (data.buffer_seconds < 1 || data.buffer_seconds > 30) {
            next.buffer_seconds = 'Buffer period must be between 1 and 30 seconds.';
        }
        setClientErrors(next);
        return Object.keys(next).length === 0;
    };

    const submit = (e: FormEvent) => {
        e.preventDefault();
        if (!validateClient()) return;

        patch(`/admin/tracks/${track.uuid}`, {
            preserveScroll: true,
            onSuccess: () => onClose(),
        });
    };

    const fieldClass = (hasErr: boolean) =>
        `w-full rounded-xl border bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 focus:outline-none dark:bg-zinc-900 dark:text-white ${
            hasErr
                ? 'border-rose-500/70 focus:border-rose-400'
                : 'border-zinc-300 focus:border-emerald-500 dark:border-zinc-800'
        }`;

    return (
        <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-track-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
            <button
                type="button"
                aria-label="Close edit track dialog"
                disabled={processing}
                onClick={onClose}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm dark:bg-black/75"
            />

            <div className="relative z-10 w-full max-w-xl rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:ring-1 dark:ring-white/5">
                <div className="mb-5 flex items-center justify-between">
                    <div>
                        <h2 id="edit-track-title" className="text-base font-semibold text-zinc-900 dark:text-white">
                            Edit Track Metadata
                        </h2>
                        <p className="text-xs text-zinc-500 dark:text-zinc-400">
                            Update details and recalibrate the chunk buffer period for this track.
                        </p>
                    </div>
                    <button
                        type="button"
                        disabled={processing}
                        onClick={onClose}
                        className="rounded-lg px-2.5 py-1 text-xs text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:text-zinc-400 dark:hover:bg-zinc-900 dark:hover:text-white"
                    >
                        Esc
                    </button>
                </div>

                <form onSubmit={submit} noValidate className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2">
                        <div>
                            <label
                                htmlFor="edit-track-name"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Track Title
                            </label>
                            <input
                                id="edit-track-name"
                                type="text"
                                value={data.title}
                                onChange={(e) => {
                                    setClientErrors((p) => ({ ...p, title: '' }));
                                    setData('title', e.target.value);
                                }}
                                aria-invalid={Boolean(mergedErrors.title)}
                                className={fieldClass(Boolean(mergedErrors.title))}
                            />
                            {mergedErrors.title && (
                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{mergedErrors.title}</p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="edit-track-artist"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Artist
                            </label>
                            <input
                                id="edit-track-artist"
                                type="text"
                                value={data.artist}
                                onChange={(e) => {
                                    setClientErrors((p) => ({ ...p, artist: '' }));
                                    setData('artist', e.target.value);
                                }}
                                aria-invalid={Boolean(mergedErrors.artist)}
                                className={fieldClass(Boolean(mergedErrors.artist))}
                            />
                            {mergedErrors.artist && (
                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{mergedErrors.artist}</p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="edit-track-album"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Album
                            </label>
                            <input
                                id="edit-track-album"
                                type="text"
                                value={data.album}
                                onChange={(e) => {
                                    setClientErrors((p) => ({ ...p, album: '' }));
                                    setData('album', e.target.value);
                                }}
                                aria-invalid={Boolean(mergedErrors.album)}
                                className={fieldClass(Boolean(mergedErrors.album))}
                            />
                            {mergedErrors.album && (
                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{mergedErrors.album}</p>
                            )}
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label
                                    htmlFor="edit-track-genre"
                                    className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    Genre
                                </label>
                                <select
                                    id="edit-track-genre"
                                    value={data.genre}
                                    onChange={(e) => {
                                        setClientErrors((p) => ({ ...p, genre: '' }));
                                        setData('genre', e.target.value);
                                    }}
                                    aria-invalid={Boolean(mergedErrors.genre)}
                                    className={fieldClass(Boolean(mergedErrors.genre))}
                                >
                                    {genres.map((g) => (
                                        <option key={g.id} value={g.name}>
                                            {g.name}
                                        </option>
                                    ))}
                                    {data.genre && !genres.some((g) => g.name === data.genre) && (
                                        <option value={data.genre}>{data.genre}</option>
                                    )}
                                </select>
                                {mergedErrors.genre && (
                                    <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">
                                        {mergedErrors.genre}
                                    </p>
                                )}
                            </div>
                            <div>
                                <label
                                    htmlFor="edit-track-bpm"
                                    className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    BPM
                                </label>
                                <input
                                    id="edit-track-bpm"
                                    type="number"
                                    min={40}
                                    max={240}
                                    value={data.bpm}
                                    onChange={(e) => {
                                        setClientErrors((p) => ({ ...p, bpm: '' }));
                                        setData('bpm', e.target.value);
                                    }}
                                    aria-invalid={Boolean(mergedErrors.bpm)}
                                    className={fieldClass(Boolean(mergedErrors.bpm))}
                                />
                                {mergedErrors.bpm && (
                                    <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{mergedErrors.bpm}</p>
                                )}
                            </div>
                        </div>
                    </div>

                    <div>
                        <label
                            htmlFor="edit-track-tags"
                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                        >
                            Tags <span className="font-normal text-zinc-500">(improves similarity matching)</span>
                        </label>
                        <TagInput
                            id="edit-track-tags"
                            value={data.tags}
                            onChange={(next) => {
                                setClientErrors((p) => ({ ...p, tags: '' }));
                                setData('tags', next);
                            }}
                            error={mergedErrors.tags}
                        />
                    </div>

                    <div>
                        <span className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                            Accent Color
                        </span>
                        <div className="flex flex-wrap items-center gap-2.5">
                            {ACCENT_PRESETS.map((hex) => (
                                <button
                                    key={hex}
                                    type="button"
                                    onClick={() => {
                                        setClientErrors((p) => ({ ...p, accent_color: '' }));
                                        setData('accent_color', hex);
                                    }}
                                    style={{ backgroundColor: hex }}
                                    className={`h-6 w-6 rounded-full transition ${
                                        data.accent_color.toLowerCase() === hex
                                            ? 'ring-2 ring-zinc-900 ring-offset-2 ring-offset-white dark:ring-white dark:ring-offset-zinc-950'
                                            : 'opacity-80 hover:opacity-100'
                                    }`}
                                    aria-label={`Select accent ${hex}`}
                                />
                            ))}
                            <input
                                type="text"
                                value={data.accent_color}
                                onChange={(e) => {
                                    setClientErrors((p) => ({ ...p, accent_color: '' }));
                                    setData('accent_color', e.target.value);
                                }}
                                aria-label="Custom hex color"
                                className="w-24 rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1 font-mono text-xs text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                            />
                        </div>
                        {mergedErrors.accent_color && (
                            <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{mergedErrors.accent_color}</p>
                        )}
                    </div>

                    <div className="rounded-xl border border-zinc-200 bg-zinc-50 p-3.5 dark:border-zinc-800 dark:bg-zinc-900/60">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                Chunk Buffer Period
                            </span>
                            <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 font-mono text-xs font-semibold text-cyan-700 dark:text-cyan-300">
                                {data.buffer_seconds}s / chunk
                            </span>
                        </div>
                        <div className="mt-2.5 flex flex-wrap items-center gap-2">
                            {BUFFER_PRESETS.map((sec) => (
                                <button
                                    key={sec}
                                    type="button"
                                    onClick={() => setData('buffer_seconds', sec)}
                                    className={`rounded-lg px-3 py-1 font-mono text-xs font-medium transition ${
                                        data.buffer_seconds === sec
                                            ? 'bg-emerald-500 font-semibold text-zinc-950'
                                            : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800'
                                    }`}
                                >
                                    {sec}s
                                </button>
                            ))}
                            <input
                                type="range"
                                min={1}
                                max={15}
                                value={data.buffer_seconds}
                                onChange={(e) => setData('buffer_seconds', Number(e.target.value))}
                                aria-label="Buffer seconds slider"
                                className="ml-2 flex-1 accent-emerald-500 dark:accent-emerald-400"
                            />
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-2">
                        <button
                            type="button"
                            disabled={processing}
                            onClick={onClose}
                            className="rounded-xl border border-zinc-200 bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={processing}
                            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                        >
                            {processing ? 'Saving...' : 'Save Changes'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
