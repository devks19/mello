import { Head, Link, router, useForm } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { DragEvent, FormEvent } from 'react';
import { AdminSettingsLayout } from '../../components/AdminSettingsLayout';
import { AlbumArt } from '../../components/AlbumArt';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { EditTrackModal } from '../../components/EditTrackModal';
import { PauseIcon, PlayIcon } from '../../components/Icons';
import { TagInput } from '../../components/TagInput';
import { useAuth } from '../../hooks/useAuth';
import { useChunkedPlayer } from '../../hooks/useChunkedPlayer';
import MusicShell from '../../layouts/MusicShell';
import { formatBytes, formatDuration } from '../../types/music';
import type { Genre, Playlist, Track } from '../../types/music';

interface Props {
    tracks: Track[];
    genres?: Genre[];
    playlists: Playlist[];
}

const BUFFER_PRESETS = [1, 2, 3, 5, 10];
const ACCENT_PRESETS = ['#10b981', '#06b6d4', '#6366f1', '#f43f5e', '#f59e0b', '#ec4899'];
const MAX_AUDIO_BYTES = 50 * 1024 * 1024;
const MAX_COVER_BYTES = 10 * 1024 * 1024;

export default function AdminUploads({ tracks, genres = [] }: Props) {
    const { can } = useAuth();
    const canUpload = can('tracks.upload');
    const canUpdate = can('tracks.update');
    const canDelete = can('tracks.delete');
    const canManageGenres = can('genres.manage');
    const { playTrack, currentTrack, isPlaying, togglePlayPause } = useChunkedPlayer();

    const audioInputRef = useRef<HTMLInputElement | null>(null);
    const coverInputRef = useRef<HTMLInputElement | null>(null);

    const [coverPreview, setCoverPreview] = useState<string | null>(null);
    const [audioFileMeta, setAudioFileMeta] = useState<{ name: string; size: number } | null>(null);
    const [audioDragging, setAudioDragging] = useState(false);
    const [coverDragging, setCoverDragging] = useState(false);
    const [clientErrors, setClientErrors] = useState<Record<string, string>>({});

    const [catalogSearch, setCatalogSearch] = useState('');
    const [editingTrack, setEditingTrack] = useState<Track | null>(null);
    const [deletingTrack, setDeletingTrack] = useState<Track | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const { data, setData, post, processing, progress, errors, reset, clearErrors } = useForm<{
        title: string;
        artist: string;
        album: string;
        genre: string;
        tags: string;
        bpm: string;
        accent_color: string;
        buffer_seconds: number;
        duration_seconds: number;
        audio: File | null;
        cover_art: File | null;
    }>({
        title: '',
        artist: '',
        album: '',
        genre: genres[0]?.name ?? 'Electronic',
        tags: '',
        bpm: '118',
        accent_color: '#10b981',
        buffer_seconds: 2,
        duration_seconds: 0,
        audio: null,
        cover_art: null,
    });

    useEffect(() => {
        return () => {
            if (coverPreview) URL.revokeObjectURL(coverPreview);
        };
    }, [coverPreview]);

    const mergedErrors = useMemo(() => {
        const combined: Record<string, string> = {};
        for (const [k, v] of Object.entries(errors)) {
            if (v) combined[k] = v;
        }
        for (const [k, v] of Object.entries(clientErrors)) {
            if (v) combined[k] = v;
        }
        return combined;
    }, [clientErrors, errors]);

    const filteredTracks = useMemo(() => {
        const q = catalogSearch.trim().toLowerCase();
        if (!q) return tracks;
        return tracks.filter(
            (t) =>
                t.title.toLowerCase().includes(q) ||
                t.artist.toLowerCase().includes(q) ||
                t.album.toLowerCase().includes(q) ||
                t.genre.toLowerCase().includes(q),
        );
    }, [catalogSearch, tracks]);

    const clearFieldError = (field: string) => {
        setClientErrors((prev) => {
            if (!prev[field]) return prev;
            const copy = { ...prev };
            delete copy[field];
            return copy;
        });
        clearErrors(field as keyof typeof data);
    };

    const handleAudioSelect = (file: File | null) => {
        clearFieldError('audio');
        if (!file) {
            setData('audio', null);
            setAudioFileMeta(null);
            setData('duration_seconds', 0);
            return;
        }

        if (file.size > MAX_AUDIO_BYTES) {
            setClientErrors((prev) => ({ ...prev, audio: 'Audio file must not exceed 50 MB.' }));
            return;
        }
        if (!/\.(wav|mp3|ogg|m4a|aac|flac|webm)$/i.test(file.name) && !file.type.startsWith('audio/')) {
            setClientErrors((prev) => ({
                ...prev,
                audio: 'Unsupported audio format. Choose WAV, MP3, OGG, M4A, AAC, FLAC, or WebM.',
            }));
            return;
        }

        setData('audio', file);
        setAudioFileMeta({ name: file.name, size: file.size });
        if (!data.title.trim()) {
            const base = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ');
            setData('title', base);
            clearFieldError('title');
        }

        const url = URL.createObjectURL(file);
        const probe = new Audio(url);
        probe.addEventListener(
            'loadedmetadata',
            () => {
                if (Number.isFinite(probe.duration) && probe.duration > 0) {
                    setData('duration_seconds', Math.max(1, Math.round(probe.duration)));
                }
                URL.revokeObjectURL(url);
            },
            { once: true },
        );
        probe.addEventListener('error', () => URL.revokeObjectURL(url), { once: true });
    };

    const handleCoverSelect = (file: File | null) => {
        clearFieldError('cover_art');
        if (coverPreview) URL.revokeObjectURL(coverPreview);

        if (!file) {
            setData('cover_art', null);
            setCoverPreview(null);
            return;
        }

        if (file.size > MAX_COVER_BYTES) {
            setClientErrors((prev) => ({ ...prev, cover_art: 'Cover art must not exceed 10 MB.' }));
            setCoverPreview(null);
            return;
        }
        if (!/\.(png|jpe?g|gif)$/i.test(file.name) && !['image/png', 'image/jpeg', 'image/gif'].includes(file.type)) {
            setClientErrors((prev) => ({ ...prev, cover_art: 'Cover art must be PNG, JPG, or GIF.' }));
            setCoverPreview(null);
            return;
        }

        setData('cover_art', file);
        setCoverPreview(URL.createObjectURL(file));
    };

    const validateForm = () => {
        const next: Record<string, string> = {};
        if (!data.audio) next.audio = 'Please select an audio file to upload.';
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
        if (!validateForm()) return;

        post('/admin/tracks', {
            forceFormData: true,
            onSuccess: () => {
                reset();
                setClientErrors({});
                setAudioFileMeta(null);
                if (audioInputRef.current) audioInputRef.current.value = '';
                if (coverInputRef.current) coverInputRef.current.value = '';
                if (coverPreview) {
                    URL.revokeObjectURL(coverPreview);
                    setCoverPreview(null);
                }
            },
        });
    };

    const onAudioDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setAudioDragging(false);
        const file = e.dataTransfer.files?.[0] ?? null;
        if (file) handleAudioSelect(file);
    };

    const onCoverDrop = (e: DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setCoverDragging(false);
        const file = e.dataTransfer.files?.[0] ?? null;
        if (file) handleCoverSelect(file);
    };

    const updateBufferPeriod = (trackUuid: string, bufferSeconds: number) => {
        router.patch(`/admin/tracks/${trackUuid}`, { buffer_seconds: bufferSeconds }, { preserveScroll: true });
    };

    const confirmDeleteTrack = () => {
        if (!deletingTrack) return;
        setDeleteLoading(true);
        router.delete(`/admin/tracks/${deletingTrack.uuid}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleteLoading(false);
                setDeletingTrack(null);
            },
        });
    };

    const audioSize = audioFileMeta?.size ?? 0;
    const estimatedChunkBytes =
        audioSize > 0 && data.duration_seconds > 0
            ? Math.max(16384, Math.round((audioSize / data.duration_seconds) * data.buffer_seconds))
            : 0;
    const estimatedChunks =
        audioSize > 0 && estimatedChunkBytes > 0 ? Math.max(1, Math.ceil(audioSize / estimatedChunkBytes)) : 0;

    const errorEntries = Object.entries(mergedErrors);

    const inputClass = (field: string) =>
        `w-full rounded-xl border bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 transition focus:outline-none dark:bg-zinc-900/90 dark:text-white dark:placeholder-zinc-500 ${
            mergedErrors[field]
                ? 'border-rose-500/70 focus:border-rose-400 ring-1 ring-rose-500/20'
                : 'border-zinc-300 focus:border-emerald-500 focus:ring-1 focus:ring-emerald-500/20 dark:border-zinc-800'
        }`;

    return (
        <>
            <Head title="Track Uploads — Admin Settings" />

            <AdminSettingsLayout
                title="Track Uploads & Buffer Periods"
                subtitle="Upload audio files with custom cover art and define how many seconds each streamed chunk buffers per song."
                sectionTitle="Track Uploads"
            >
                {/* Modern Upload Studio Card */}
                {canUpload && (
                    <section className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white shadow-sm dark:border-zinc-800/90 dark:bg-zinc-950/95 dark:shadow-xl">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-200/80 bg-zinc-50/80 px-6 py-4 dark:border-zinc-800/80 dark:bg-zinc-900/40">
                            <div>
                                <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                                    New Track Ingestion
                                </h2>
                                <p className="text-xs text-zinc-600 dark:text-zinc-400">
                                    Files are validated, inspected for frame-aligned chunk boundaries, and pre-cached.
                                </p>
                            </div>
                            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 font-mono text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                                Max 50 MB audio · 10 MB cover
                            </span>
                        </div>

                        <form onSubmit={submit} noValidate className="space-y-6 p-6">
                            {errorEntries.length > 0 && (
                                <div
                                    role="alert"
                                    className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-200"
                                >
                                    <div className="font-semibold text-rose-800 dark:text-rose-300">
                                        Please fix {errorEntries.length}{' '}
                                        {errorEntries.length === 1 ? 'issue' : 'issues'} before publishing:
                                    </div>
                                    <ul className="mt-1.5 list-inside list-disc space-y-0.5">
                                        {errorEntries.map(([field, message]) => (
                                            <li key={field}>{message}</li>
                                        ))}
                                    </ul>
                                </div>
                            )}

                            <div className="grid gap-6 lg:grid-cols-12">
                                {/* Left Column: Drag & Drop Media Zones */}
                                <div className="space-y-5 lg:col-span-5">
                                    {/* Audio Dropzone */}
                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between text-xs">
                                            <label
                                                htmlFor="admin-audio"
                                                className="font-medium text-zinc-800 dark:text-zinc-200"
                                            >
                                                Audio Track <span className="text-rose-500 dark:text-rose-400">*</span>
                                            </label>
                                            <span className="text-[11px] text-zinc-500">WAV, MP3, OGG, M4A, FLAC</span>
                                        </div>

                                        <div
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                setAudioDragging(true);
                                            }}
                                            onDragLeave={() => setAudioDragging(false)}
                                            onDrop={onAudioDrop}
                                            className={`relative rounded-2xl border-2 border-dashed p-5 transition ${
                                                mergedErrors.audio
                                                    ? 'border-rose-500/60 bg-rose-500/5'
                                                    : audioDragging
                                                      ? 'border-emerald-400 bg-emerald-500/10'
                                                      : 'border-zinc-300 bg-zinc-50 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-700'
                                            }`}
                                        >
                                            <input
                                                ref={audioInputRef}
                                                id="admin-audio"
                                                type="file"
                                                accept="audio/*,.wav,.mp3,.ogg,.m4a,.flac"
                                                onChange={(e) => handleAudioSelect(e.target.files?.[0] ?? null)}
                                                className="sr-only"
                                            />

                                            {audioFileMeta ? (
                                                <div className="flex items-center justify-between gap-3">
                                                    <div className="flex min-w-0 items-center gap-3">
                                                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                                                            ♫
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                                                                {audioFileMeta.name}
                                                            </div>
                                                            <div className="mt-0.5 font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                                                {formatBytes(audioFileMeta.size)}
                                                                {data.duration_seconds > 0
                                                                    ? ` · ${formatDuration(data.duration_seconds)}`
                                                                    : ''}
                                                            </div>
                                                        </div>
                                                    </div>
                                                    <div className="flex shrink-0 items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            onClick={() => audioInputRef.current?.click()}
                                                            className="rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                                                        >
                                                            Replace
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (audioInputRef.current)
                                                                    audioInputRef.current.value = '';
                                                                handleAudioSelect(null);
                                                            }}
                                                            className="rounded-lg px-2 py-1 text-[11px] text-zinc-500 hover:text-rose-500 dark:text-zinc-400 dark:hover:text-rose-300"
                                                        >
                                                            ✕
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="text-center">
                                                    <div className="mx-auto mb-2 flex h-10 w-10 items-center justify-center rounded-xl border border-zinc-200 bg-white text-emerald-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-emerald-400">
                                                        ⬆
                                                    </div>
                                                    <p className="text-xs font-medium text-zinc-700 dark:text-zinc-200">
                                                        Drop an audio file here, or{' '}
                                                        <button
                                                            type="button"
                                                            onClick={() => audioInputRef.current?.click()}
                                                            className="font-semibold text-emerald-600 underline underline-offset-2 hover:text-emerald-500 dark:text-emerald-400 dark:hover:text-emerald-300"
                                                        >
                                                            browse files
                                                        </button>
                                                    </p>
                                                    <p className="mt-1 text-[11px] text-zinc-500">
                                                        WAV tracks automatically extract exact BPM sample-rate chunks
                                                        and waveform bars.
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                        {mergedErrors.audio && (
                                            <p className="mt-1.5 text-xs text-rose-500 dark:text-rose-400">
                                                {mergedErrors.audio}
                                            </p>
                                        )}
                                    </div>

                                    {/* Cover Art Dropzone */}
                                    <div>
                                        <div className="mb-1.5 flex items-center justify-between text-xs">
                                            <label
                                                htmlFor="admin-cover"
                                                className="font-medium text-zinc-800 dark:text-zinc-200"
                                            >
                                                Cover Artwork <span className="text-zinc-500">(optional)</span>
                                            </label>
                                            <span className="text-[11px] text-zinc-500">PNG, JPG, GIF</span>
                                        </div>

                                        <div
                                            onDragOver={(e) => {
                                                e.preventDefault();
                                                setCoverDragging(true);
                                            }}
                                            onDragLeave={() => setCoverDragging(false)}
                                            onDrop={onCoverDrop}
                                            className={`flex items-center gap-4 rounded-2xl border-2 border-dashed p-4 transition ${
                                                mergedErrors.cover_art
                                                    ? 'border-rose-500/60 bg-rose-500/5'
                                                    : coverDragging
                                                      ? 'border-emerald-400 bg-emerald-500/10'
                                                      : 'border-zinc-300 bg-zinc-50 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-zinc-700'
                                            }`}
                                        >
                                            <input
                                                ref={coverInputRef}
                                                id="admin-cover"
                                                type="file"
                                                accept="image/png,image/jpeg,image/gif"
                                                onChange={(e) => handleCoverSelect(e.target.files?.[0] ?? null)}
                                                className="sr-only"
                                            />

                                            <div
                                                className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950"
                                                style={
                                                    !coverPreview
                                                        ? {
                                                              background: `radial-gradient(circle at 30% 30%, ${data.accent_color}55, #09090b 80%)`,
                                                          }
                                                        : undefined
                                                }
                                            >
                                                {coverPreview ? (
                                                    <img
                                                        src={coverPreview}
                                                        alt="Uploaded cover preview"
                                                        className="h-full w-full object-cover"
                                                    />
                                                ) : (
                                                    <span className="text-[11px] font-medium text-zinc-200">
                                                        Auto Art
                                                    </span>
                                                )}
                                            </div>

                                            <div className="min-w-0 flex-1 space-y-2">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => coverInputRef.current?.click()}
                                                        className="rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-100 dark:hover:bg-zinc-700"
                                                    >
                                                        {coverPreview ? 'Change Cover' : 'Upload Cover Art'}
                                                    </button>
                                                    {coverPreview && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (coverInputRef.current)
                                                                    coverInputRef.current.value = '';
                                                                handleCoverSelect(null);
                                                            }}
                                                            className="rounded-lg px-2 py-1 text-xs text-zinc-500 hover:text-rose-500 dark:text-zinc-400 dark:hover:text-rose-300"
                                                        >
                                                            Remove
                                                        </button>
                                                    )}
                                                </div>
                                                <p className="text-[11px] leading-relaxed text-zinc-500">
                                                    Resized &amp; cached into <code>96x96</code> thumbnails and{' '}
                                                    <code>400x400</code> covers automatically.
                                                </p>
                                            </div>
                                        </div>
                                        {mergedErrors.cover_art && (
                                            <p className="mt-1.5 text-xs text-rose-500 dark:text-rose-400">
                                                {mergedErrors.cover_art}
                                            </p>
                                        )}
                                    </div>

                                    {/* Accent Color Picker */}
                                    <div className="rounded-xl border border-zinc-200/90 bg-zinc-50 p-3.5 dark:border-zinc-800/80 dark:bg-zinc-900/40">
                                        <div className="mb-2 flex items-center justify-between">
                                            <span className="text-xs font-medium text-zinc-800 dark:text-zinc-200">
                                                Accent Theme Color
                                            </span>
                                            <span className="font-mono text-[11px] text-zinc-500 dark:text-zinc-400">
                                                {data.accent_color}
                                            </span>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            {ACCENT_PRESETS.map((hex) => (
                                                <button
                                                    key={hex}
                                                    type="button"
                                                    onClick={() => {
                                                        clearFieldError('accent_color');
                                                        setData('accent_color', hex);
                                                    }}
                                                    style={{ backgroundColor: hex }}
                                                    className={`h-6 w-6 rounded-full transition ${
                                                        data.accent_color.toLowerCase() === hex
                                                            ? 'ring-2 ring-zinc-900 ring-offset-2 ring-offset-zinc-50 dark:ring-white dark:ring-offset-zinc-950'
                                                            : 'opacity-80 hover:opacity-100'
                                                    }`}
                                                    aria-label={`Accent ${hex}`}
                                                />
                                            ))}
                                            <input
                                                type="text"
                                                value={data.accent_color}
                                                onChange={(e) => {
                                                    clearFieldError('accent_color');
                                                    setData('accent_color', e.target.value);
                                                }}
                                                aria-label="Custom hex color"
                                                className="ml-auto w-24 rounded-lg border border-zinc-300 bg-white px-2.5 py-1 font-mono text-xs text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-200"
                                            />
                                        </div>
                                        {mergedErrors.accent_color && (
                                            <p className="mt-1.5 text-xs text-rose-500 dark:text-rose-400">
                                                {mergedErrors.accent_color}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {/* Right Column: Metadata Fields & Buffer Period */}
                                <div className="space-y-5 lg:col-span-7">
                                    <div className="grid gap-4 sm:grid-cols-2">
                                        <div>
                                            <label
                                                htmlFor="track-title"
                                                className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                                            >
                                                Track Title <span className="text-rose-500 dark:text-rose-400">*</span>
                                            </label>
                                            <input
                                                id="track-title"
                                                type="text"
                                                value={data.title}
                                                onChange={(e) => {
                                                    clearFieldError('title');
                                                    setData('title', e.target.value);
                                                }}
                                                placeholder="e.g. Midnight Signal"
                                                aria-invalid={Boolean(mergedErrors.title)}
                                                className={inputClass('title')}
                                            />
                                            {mergedErrors.title && (
                                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">
                                                    {mergedErrors.title}
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="track-artist"
                                                className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                                            >
                                                Artist <span className="text-rose-500 dark:text-rose-400">*</span>
                                            </label>
                                            <input
                                                id="track-artist"
                                                type="text"
                                                value={data.artist}
                                                onChange={(e) => {
                                                    clearFieldError('artist');
                                                    setData('artist', e.target.value);
                                                }}
                                                placeholder="e.g. Kairo Pulse"
                                                aria-invalid={Boolean(mergedErrors.artist)}
                                                className={inputClass('artist')}
                                            />
                                            {mergedErrors.artist && (
                                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">
                                                    {mergedErrors.artist}
                                                </p>
                                            )}
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="track-album"
                                                className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                                            >
                                                Album <span className="text-rose-500 dark:text-rose-400">*</span>
                                            </label>
                                            <input
                                                id="track-album"
                                                type="text"
                                                value={data.album}
                                                onChange={(e) => {
                                                    clearFieldError('album');
                                                    setData('album', e.target.value);
                                                }}
                                                placeholder="e.g. Afterglow"
                                                aria-invalid={Boolean(mergedErrors.album)}
                                                className={inputClass('album')}
                                            />
                                            {mergedErrors.album && (
                                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">
                                                    {mergedErrors.album}
                                                </p>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-2 gap-3">
                                            <div>
                                                <div className="mb-1.5 flex items-center justify-between">
                                                    <label
                                                        htmlFor="track-genre"
                                                        className="block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                                                    >
                                                        Genre{' '}
                                                        <span className="text-rose-500 dark:text-rose-400">*</span>
                                                    </label>
                                                    {canManageGenres && (
                                                        <Link
                                                            href="/admin/genres"
                                                            className="text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                                                        >
                                                            Customize →
                                                        </Link>
                                                    )}
                                                </div>
                                                <select
                                                    id="track-genre"
                                                    value={data.genre}
                                                    onChange={(e) => {
                                                        clearFieldError('genre');
                                                        setData('genre', e.target.value);
                                                    }}
                                                    aria-invalid={Boolean(mergedErrors.genre)}
                                                    className={inputClass('genre')}
                                                >
                                                    {genres.length === 0 ? (
                                                        <option value="Electronic">Electronic</option>
                                                    ) : (
                                                        genres.map((g) => (
                                                            <option key={g.id} value={g.name}>
                                                                {g.name}
                                                            </option>
                                                        ))
                                                    )}
                                                    {data.genre &&
                                                        genres.length > 0 &&
                                                        !genres.some((g) => g.name === data.genre) && (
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
                                                    htmlFor="track-bpm"
                                                    className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                                                >
                                                    BPM <span className="text-zinc-500">(40–240)</span>
                                                </label>
                                                <input
                                                    id="track-bpm"
                                                    type="number"
                                                    min={40}
                                                    max={240}
                                                    value={data.bpm}
                                                    onChange={(e) => {
                                                        clearFieldError('bpm');
                                                        setData('bpm', e.target.value);
                                                    }}
                                                    aria-invalid={Boolean(mergedErrors.bpm)}
                                                    className={inputClass('bpm')}
                                                />
                                                {mergedErrors.bpm && (
                                                    <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">
                                                        {mergedErrors.bpm}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        <div>
                                            <label
                                                htmlFor="track-tags"
                                                className="mb-1.5 block text-xs font-medium text-zinc-800 dark:text-zinc-200"
                                            >
                                                Tags{' '}
                                                <span className="font-normal text-zinc-500">
                                                    (used by similarity &amp; recommendation engine)
                                                </span>
                                            </label>
                                            <TagInput
                                                id="track-tags"
                                                value={data.tags}
                                                onChange={(next) => {
                                                    clearFieldError('tags');
                                                    setData('tags', next);
                                                }}
                                                error={mergedErrors.tags}
                                            />
                                        </div>
                                    </div>

                                    {/* Buffer Period Selector */}
                                    <div className="rounded-2xl border border-zinc-200/90 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-zinc-900/60">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div>
                                                <label
                                                    htmlFor="buffer-seconds-range"
                                                    className="text-xs font-semibold text-zinc-900 dark:text-white"
                                                >
                                                    Chunk Buffer Period
                                                </label>
                                                <p className="text-[11px] text-zinc-600 dark:text-zinc-400">
                                                    Defines how many seconds each chunk holds. Only 1 chunk loads
                                                    initially; further chunks stream on schedule.
                                                </p>
                                            </div>
                                            <span className="rounded-full bg-cyan-500/15 px-3 py-1 font-mono text-xs font-bold text-cyan-700 dark:text-cyan-300">
                                                {data.buffer_seconds}s / chunk
                                            </span>
                                        </div>

                                        <div className="mt-3.5 flex flex-wrap items-center gap-2">
                                            {BUFFER_PRESETS.map((sec) => (
                                                <button
                                                    key={sec}
                                                    type="button"
                                                    onClick={() => {
                                                        clearFieldError('buffer_seconds');
                                                        setData('buffer_seconds', sec);
                                                    }}
                                                    className={`rounded-xl px-3.5 py-1.5 font-mono text-xs font-medium transition ${
                                                        data.buffer_seconds === sec
                                                            ? 'bg-emerald-500 font-semibold text-zinc-950 shadow-sm'
                                                            : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-800'
                                                    }`}
                                                >
                                                    {sec}s
                                                </button>
                                            ))}
                                            <input
                                                id="buffer-seconds-range"
                                                type="range"
                                                min={1}
                                                max={15}
                                                value={data.buffer_seconds}
                                                onChange={(e) => {
                                                    clearFieldError('buffer_seconds');
                                                    setData('buffer_seconds', Number(e.target.value));
                                                }}
                                                className="ml-2 flex-1 accent-emerald-500 dark:accent-emerald-400"
                                            />
                                        </div>

                                        {estimatedChunks > 0 && (
                                            <div className="mt-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                                                Chunk plan: ~{formatBytes(estimatedChunkBytes)} per chunk ·{' '}
                                                {estimatedChunks} chunks total
                                            </div>
                                        )}
                                        {mergedErrors.buffer_seconds && (
                                            <p className="mt-1.5 text-xs text-rose-500 dark:text-rose-400">
                                                {mergedErrors.buffer_seconds}
                                            </p>
                                        )}
                                    </div>

                                    {progress && (
                                        <div className="space-y-1.5 rounded-xl border border-zinc-200 bg-zinc-50 p-3 dark:border-zinc-800 dark:bg-zinc-900/50">
                                            <div className="flex justify-between text-xs text-zinc-700 dark:text-zinc-300">
                                                <span>Uploading track &amp; cover art...</span>
                                                <span className="font-mono">{progress.percentage}%</span>
                                            </div>
                                            <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                                                <div
                                                    className="h-full bg-emerald-500 transition-all"
                                                    style={{ width: `${progress.percentage ?? 0}%` }}
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div className="flex items-center justify-end gap-3 pt-1">
                                        <button
                                            type="button"
                                            disabled={processing}
                                            onClick={() => {
                                                reset();
                                                setClientErrors({});
                                                clearErrors();
                                                setAudioFileMeta(null);
                                                if (audioInputRef.current) audioInputRef.current.value = '';
                                                if (coverInputRef.current) coverInputRef.current.value = '';
                                                if (coverPreview) {
                                                    URL.revokeObjectURL(coverPreview);
                                                    setCoverPreview(null);
                                                }
                                            }}
                                            className="rounded-xl border border-zinc-200 bg-zinc-100 px-4 py-2.5 text-xs font-medium text-zinc-700 hover:bg-zinc-200 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                                        >
                                            Reset Form
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={processing}
                                            className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-zinc-950 shadow-sm transition hover:bg-emerald-400 disabled:opacity-50"
                                        >
                                            {processing ? 'Uploading & Indexing...' : 'Upload & Publish Track'}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        </form>
                    </section>
                )}

                {/* Catalog Tracks Management */}
                <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <h2 className="text-sm font-semibold text-zinc-800 dark:text-zinc-200">
                            Catalog Tracks ({filteredTracks.length}
                            {catalogSearch ? ` of ${tracks.length}` : ''})
                        </h2>
                        <input
                            type="search"
                            value={catalogSearch}
                            onChange={(e) => setCatalogSearch(e.target.value)}
                            placeholder="Filter tracks..."
                            className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:border-emerald-500 focus:outline-none sm:w-64 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-white dark:placeholder-zinc-500"
                        />
                    </div>

                    <div className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/80 dark:bg-zinc-950/60">
                        {filteredTracks.length === 0 ? (
                            <div className="p-8 text-center text-xs text-zinc-500">
                                No tracks match your search filter.
                            </div>
                        ) : (
                            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/60">
                                {filteredTracks.map((track) => {
                                    const isCurrent = currentTrack?.id === track.id;
                                    const totalChunks = Math.max(
                                        1,
                                        Math.ceil(track.file_size / (track.chunk_size || 65536)),
                                    );

                                    return (
                                        <div
                                            key={track.id}
                                            className="flex flex-wrap items-center justify-between gap-4 px-4 py-3.5 transition hover:bg-zinc-50 sm:px-5 dark:hover:bg-zinc-900/40"
                                        >
                                            <div className="flex min-w-0 flex-1 items-center gap-3.5">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        if (isCurrent) togglePlayPause();
                                                        else playTrack(track, tracks);
                                                    }}
                                                    className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg ring-1 ring-black/10 dark:ring-white/10"
                                                >
                                                    <AlbumArt track={track} variant="thumb" className="h-full w-full" />
                                                    <span className="absolute inset-0 flex items-center justify-center bg-black/45 text-white opacity-0 transition hover:opacity-100">
                                                        {isCurrent && isPlaying ? (
                                                            <PauseIcon className="h-4 w-4" />
                                                        ) : (
                                                            <PlayIcon className="ml-0.5 h-4 w-4" />
                                                        )}
                                                    </span>
                                                </button>

                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                                                            {track.title}
                                                        </span>
                                                        <span className="rounded bg-zinc-100 px-1.5 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                                                            {track.bpm} BPM
                                                        </span>
                                                    </div>
                                                    <div className="truncate text-xs text-zinc-500 dark:text-zinc-400">
                                                        {track.artist} · {track.album} ·{' '}
                                                        <span className="font-mono text-zinc-500">
                                                            {track.audio_mime || 'audio/wav'} ·{' '}
                                                            {formatBytes(track.file_size)} ({totalChunks} chunks of{' '}
                                                            {formatBytes(track.chunk_size)})
                                                        </span>
                                                    </div>
                                                    {track.tags && track.tags.length > 0 && (
                                                        <div className="mt-1 flex flex-wrap gap-1">
                                                            {track.tags.slice(0, 5).map((tag) => (
                                                                <span
                                                                    key={tag}
                                                                    className="rounded-full bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-700 dark:text-emerald-300"
                                                                >
                                                                    #{tag}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-2">
                                                {canUpdate && (
                                                    <>
                                                        <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                                            Buffer:
                                                        </span>
                                                        <select
                                                            aria-label={`Buffer period for ${track.title}`}
                                                            value={track.buffer_seconds || 2}
                                                            onChange={(e) =>
                                                                updateBufferPeriod(track.uuid, Number(e.target.value))
                                                            }
                                                            className="rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-emerald-700 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-emerald-300"
                                                        >
                                                            {[1, 2, 3, 4, 5, 8, 10, 15].map((sec) => (
                                                                <option key={sec} value={sec}>
                                                                    {sec}s / chunk
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </>
                                                )}

                                                <button
                                                    type="button"
                                                    onClick={() => playTrack(track, tracks)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-zinc-100 px-3 py-1.5 text-xs font-medium text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-200 dark:bg-zinc-900 dark:text-zinc-200 dark:ring-zinc-800 dark:hover:bg-zinc-800"
                                                >
                                                    <PlayIcon className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                                                    <span>Stream</span>
                                                </button>

                                                {canUpdate && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingTrack(track)}
                                                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                                                    >
                                                        Edit
                                                    </button>
                                                )}

                                                {canDelete && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeletingTrack(track)}
                                                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                                                    >
                                                        Delete
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>
            </AdminSettingsLayout>

            <EditTrackModal track={editingTrack} genres={genres} onClose={() => setEditingTrack(null)} />

            <ConfirmDialog
                open={deletingTrack !== null}
                title={deletingTrack ? `Delete "${deletingTrack.title}"?` : 'Delete track?'}
                description={
                    deletingTrack
                        ? `This permanently deletes "${deletingTrack.title}" by ${deletingTrack.artist}, removes its stored audio and cover art files, and removes it from all playlists.`
                        : ''
                }
                confirmLabel="Delete Track"
                loading={deleteLoading}
                onConfirm={confirmDeleteTrack}
                onCancel={() => setDeletingTrack(null)}
            />
        </>
    );
}

AdminUploads.layout = MusicShell;
