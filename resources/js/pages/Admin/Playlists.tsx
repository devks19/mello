import { Head, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { AdminSettingsLayout } from '../../components/AdminSettingsLayout';
import { AlbumArt } from '../../components/AlbumArt';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CoverArtPicker } from '../../components/CoverArtPicker';
import { PlayIcon } from '../../components/Icons';
import { PlaylistArt } from '../../components/PlaylistArt';
import { useChunkedPlayer } from '../../hooks/useChunkedPlayer';
import MusicShell from '../../layouts/MusicShell';
import { playlistArtworkUrl } from '../../types/music';
import type { Playlist, Track } from '../../types/music';

interface Props {
    publicPlaylists: Playlist[];
    tracks: Track[];
}

export default function AdminPlaylists({ publicPlaylists, tracks }: Props) {
    const { playTrack } = useChunkedPlayer();

    const [expandedId, setExpandedId] = useState<number | null>(publicPlaylists[0]?.id ?? null);
    const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
    const [editName, setEditName] = useState('');
    const [editDescription, setEditDescription] = useState('');
    const [editCoverArt, setEditCoverArt] = useState<File | null>(null);
    const [editCoverError, setEditCoverError] = useState<string | undefined>(undefined);
    const [editSaving, setEditSaving] = useState(false);

    const [deletingPlaylist, setDeletingPlaylist] = useState<Playlist | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const { data, setData, post, processing, errors, reset, clearErrors, setError } = useForm<{
        name: string;
        description: string;
        track_ids: number[];
        cover_art: File | null;
    }>({
        name: '',
        description: '',
        track_ids: [],
        cover_art: null,
    });

    const toggleTrackSelection = (id: number) => {
        setData(
            'track_ids',
            data.track_ids.includes(id) ? data.track_ids.filter((item) => item !== id) : [...data.track_ids, id],
        );
    };

    const submitCreate = (e: FormEvent) => {
        e.preventDefault();
        post('/admin/playlists', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => reset(),
        });
    };

    const startEdit = (pl: Playlist) => {
        setEditingPlaylist(pl);
        setEditName(pl.name);
        setEditDescription(pl.description ?? '');
        setEditCoverArt(null);
        setEditCoverError(undefined);
    };

    const submitEdit = (e: FormEvent) => {
        e.preventDefault();
        if (!editingPlaylist) return;
        setEditSaving(true);
        router.patch(
            `/admin/playlists/${editingPlaylist.uuid}`,
            {
                name: editName,
                description: editDescription,
                ...(editCoverArt ? { cover_art: editCoverArt } : {}),
            },
            {
                forceFormData: true,
                preserveScroll: true,
                onSuccess: () => setEditingPlaylist(null),
                onFinish: () => setEditSaving(false),
            },
        );
    };

    const confirmDelete = () => {
        if (!deletingPlaylist) return;
        setDeleteLoading(true);
        router.delete(`/admin/playlists/${deletingPlaylist.uuid}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleteLoading(false);
                setDeletingPlaylist(null);
            },
        });
    };

    const addTrack = (playlistUuid: string, trackId: number) => {
        router.post(`/admin/playlists/${playlistUuid}/tracks`, { track_id: trackId }, { preserveScroll: true });
    };

    const removeTrack = (playlistUuid: string, trackUuid: string) => {
        router.delete(`/admin/playlists/${playlistUuid}/tracks/${trackUuid}`, { preserveScroll: true });
    };

    return (
        <>
            <Head title="Public Playlists — Admin Settings" />

            <AdminSettingsLayout
                title="Public Playlists"
                subtitle="Curate catalog playlists managed exclusively by Admins and showcased on every user’s Home Feed."
                sectionTitle="Public Playlists"
            >
                {/* Create Public Playlist Form */}
                <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-zinc-950/80">
                    <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                                Create Public Catalog Playlist
                            </h2>
                            <p className="text-xs text-zinc-500 dark:text-zinc-400">
                                Featured across the Home Feed for all signed-in users and guests (read-only for
                                non-admins).
                            </p>
                        </div>
                        <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                            Visible on Home Feed
                        </span>
                    </div>

                    <form onSubmit={submitCreate} className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div>
                                <label
                                    htmlFor="pub-pl-name"
                                    className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    Playlist Name <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    id="pub-pl-name"
                                    type="text"
                                    value={data.name}
                                    onChange={(e) => {
                                        clearErrors('name');
                                        setData('name', e.target.value);
                                    }}
                                    placeholder="e.g. Weekend Synth Essentials"
                                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                />
                                {errors.name && <p className="mt-1 text-xs text-rose-500">{errors.name}</p>}
                            </div>

                            <div>
                                <label
                                    htmlFor="pub-pl-desc"
                                    className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    Description
                                </label>
                                <input
                                    id="pub-pl-desc"
                                    type="text"
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    placeholder="Editor picks curated for every listener..."
                                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                />
                            </div>
                        </div>

                        <div>
                            <CoverArtPicker
                                id="pub-pl-cover"
                                file={data.cover_art}
                                error={errors.cover_art}
                                onChange={(file, errMsg) => {
                                    clearErrors('cover_art');
                                    setData('cover_art', file);
                                    if (errMsg) setError('cover_art', errMsg);
                                }}
                            />
                        </div>

                        <div>
                            <div className="mb-2 text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                Initial Tracks ({data.track_ids.length} selected)
                            </div>
                            <div className="grid max-h-44 gap-2 overflow-y-auto rounded-xl border border-zinc-200 p-3 sm:grid-cols-2 lg:grid-cols-3 dark:border-zinc-800">
                                {tracks.map((track) => {
                                    const checked = data.track_ids.includes(track.id);
                                    return (
                                        <label
                                            key={track.id}
                                            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-xs transition ${
                                                checked
                                                    ? 'border-emerald-500/40 bg-emerald-500/10'
                                                    : 'border-zinc-200/80 bg-zinc-50/50 dark:border-zinc-800 dark:bg-zinc-900/50'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleTrackSelection(track.id)}
                                                className="h-3.5 w-3.5 accent-emerald-500"
                                            />
                                            <span className="min-w-0 truncate font-medium text-zinc-900 dark:text-white">
                                                {track.title}
                                            </span>
                                        </label>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="submit"
                                disabled={processing}
                                className="rounded-xl bg-emerald-500 px-5 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                            >
                                {processing ? 'Publishing...' : '+ Publish Public Playlist'}
                            </button>
                        </div>
                    </form>
                </section>

                {/* Existing Public Playlists */}
                <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                        Published Public Playlists ({publicPlaylists.length})
                    </h2>

                    {publicPlaylists.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-zinc-300 p-8 text-center text-xs text-zinc-500 dark:border-zinc-800">
                            No public catalog playlists published yet.
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {publicPlaylists.map((playlist) => {
                                const listTracks = playlist.tracks ?? [];
                                const existingIds = new Set(listTracks.map((t) => t.id));
                                const available = tracks.filter((t) => !existingIds.has(t.id));
                                const expanded = expandedId === playlist.id;
                                const isEditing = editingPlaylist?.id === playlist.id;

                                return (
                                    <div
                                        key={playlist.id}
                                        className="overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:border-zinc-800/80 dark:bg-zinc-950/70"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                                            {isEditing ? (
                                                <form onSubmit={submitEdit} className="w-full space-y-3">
                                                    <div className="flex flex-wrap items-center gap-3">
                                                        <input
                                                            type="text"
                                                            value={editName}
                                                            onChange={(e) => setEditName(e.target.value)}
                                                            className="w-56 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={editDescription}
                                                            onChange={(e) => setEditDescription(e.target.value)}
                                                            placeholder="Description..."
                                                            className="min-w-48 flex-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                                        />
                                                        <button
                                                            type="submit"
                                                            disabled={editSaving}
                                                            className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950"
                                                        >
                                                            {editSaving ? 'Saving...' : 'Save'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditingPlaylist(null)}
                                                            className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
                                                        >
                                                            Cancel
                                                        </button>
                                                    </div>
                                                    <CoverArtPicker
                                                        id={`edit-pub-pl-cover-${playlist.uuid}`}
                                                        label="Replace Cover Art (optional)"
                                                        compact
                                                        file={editCoverArt}
                                                        existingUrl={
                                                            playlist.art_path
                                                                ? playlistArtworkUrl(playlist, 'thumb')
                                                                : null
                                                        }
                                                        error={editCoverError}
                                                        onChange={(file, errMsg) => {
                                                            setEditCoverArt(file);
                                                            setEditCoverError(errMsg);
                                                        }}
                                                    />
                                                </form>
                                            ) : (
                                                <>
                                                    <div className="flex min-w-0 flex-1 items-center gap-3.5">
                                                        <PlaylistArt
                                                            playlist={playlist}
                                                            variant="thumb"
                                                            className="h-12 w-12 shrink-0 rounded-xl ring-1 ring-black/10 dark:ring-white/10"
                                                        />
                                                        <div className="min-w-0 flex-1">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <h3 className="text-base font-semibold text-zinc-900 dark:text-white">
                                                                    {playlist.name}
                                                                </h3>
                                                                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                                    For You
                                                                </span>
                                                                <span className="font-mono text-xs text-zinc-500">
                                                                    {listTracks.length}{' '}
                                                                    {listTracks.length === 1 ? 'track' : 'tracks'}
                                                                </span>
                                                            </div>
                                                            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                                                                {playlist.description ||
                                                                    'Featured playlist on Home Feed.'}
                                                            </p>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {listTracks.length > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => playTrack(listTracks[0], listTracks)}
                                                                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                                                            >
                                                                <PlayIcon className="h-3.5 w-3.5" />
                                                                <span>Play</span>
                                                            </button>
                                                        )}
                                                        <button
                                                            type="button"
                                                            onClick={() => setExpandedId(expanded ? null : playlist.id)}
                                                            className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                                                        >
                                                            {expanded ? 'Hide Tracks' : 'Curate Tracks'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => startEdit(playlist)}
                                                            className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                                                        >
                                                            Edit
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeletingPlaylist(playlist)}
                                                            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                                                        >
                                                            Delete
                                                        </button>
                                                    </div>
                                                </>
                                            )}
                                        </div>

                                        {expanded && (
                                            <div className="space-y-4 border-t border-zinc-200/80 bg-zinc-50/70 p-5 dark:border-zinc-800/80 dark:bg-zinc-900/30">
                                                <div className="space-y-2">
                                                    <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                                        Tracks in Playlist
                                                    </div>
                                                    {listTracks.length === 0 ? (
                                                        <p className="text-xs text-zinc-500">
                                                            No tracks assigned yet. Add from below.
                                                        </p>
                                                    ) : (
                                                        <div className="space-y-1.5">
                                                            {listTracks.map((track) => (
                                                                <div
                                                                    key={track.id}
                                                                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-200/80 bg-white px-3 py-2 dark:border-zinc-800 dark:bg-zinc-950"
                                                                >
                                                                    <div className="flex min-w-0 items-center gap-2.5">
                                                                        <AlbumArt
                                                                            track={track}
                                                                            variant="thumb"
                                                                            className="h-8 w-8 shrink-0 rounded-lg"
                                                                        />
                                                                        <div className="min-w-0">
                                                                            <div className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                                                                                {track.title}
                                                                            </div>
                                                                            <div className="truncate text-[11px] text-zinc-500">
                                                                                {track.artist}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() =>
                                                                            removeTrack(playlist.uuid, track.uuid)
                                                                        }
                                                                        className="rounded-lg border border-zinc-200 px-2.5 py-1 text-[11px] text-zinc-600 hover:border-rose-500/40 hover:text-rose-600 dark:border-zinc-800 dark:text-zinc-400"
                                                                    >
                                                                        Remove
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                {available.length > 0 && (
                                                    <div className="space-y-2">
                                                        <div className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                                                            Add Tracks
                                                        </div>
                                                        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                                                            {available.map((track) => (
                                                                <button
                                                                    key={track.id}
                                                                    type="button"
                                                                    onClick={() => addTrack(playlist.uuid, track.id)}
                                                                    className="flex items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3 py-2 text-left text-xs transition hover:border-emerald-500/40 dark:border-zinc-800 dark:bg-zinc-950"
                                                                >
                                                                    <span className="truncate font-medium text-zinc-800 dark:text-zinc-200">
                                                                        {track.title}
                                                                    </span>
                                                                    <span className="shrink-0 text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
                                                                        + Add
                                                                    </span>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>
            </AdminSettingsLayout>

            <ConfirmDialog
                open={deletingPlaylist !== null}
                title={deletingPlaylist ? `Delete "${deletingPlaylist.name}"?` : 'Delete public playlist?'}
                description="This removes the curated public playlist from every user's Home Feed."
                confirmLabel="Delete Public Playlist"
                loading={deleteLoading}
                onConfirm={confirmDelete}
                onCancel={() => setDeletingPlaylist(null)}
            />
        </>
    );
}

AdminPlaylists.layout = MusicShell;
