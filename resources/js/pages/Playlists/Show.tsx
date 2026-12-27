import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { AlbumArt } from '../../components/AlbumArt';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { CoverArtPicker } from '../../components/CoverArtPicker';
import { PlayIcon } from '../../components/Icons';
import { PlaylistArt } from '../../components/PlaylistArt';
import { useAuth } from '../../hooks/useAuth';
import { useChunkedPlayer } from '../../hooks/useChunkedPlayer';
import { useRecommendations } from '../../hooks/useRecommendations';
import MusicShell from '../../layouts/MusicShell';
import { formatDuration, playlistArtworkUrl } from '../../types/music';
import type { Playlist, Track } from '../../types/music';

interface Props {
    playlist: Playlist;
    playlists: Playlist[];
    allTracks: Track[];
    isVirtualLiked?: boolean;
}

export default function PlaylistShow({ playlist, allTracks, isVirtualLiked = false }: Props) {
    const { isAuthenticated, can } = useAuth();
    const isPublic = Boolean(playlist.is_public);
    const canUpdate =
        !isVirtualLiked && isAuthenticated && (isPublic ? can('public_playlists.manage') : can('playlists.update'));
    const canDelete =
        !isVirtualLiked && isAuthenticated && (isPublic ? can('public_playlists.manage') : can('playlists.delete'));
    const { currentTrack, isPlaying, playTrack, togglePlayPause } = useChunkedPlayer();
    const { toggleLike } = useRecommendations();
    const [editing, setEditing] = useState(false);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const { data, setData, patch, processing, errors, setError, clearErrors } = useForm<{
        name: string;
        description: string;
        cover_art: File | null;
    }>({
        name: playlist.name,
        description: playlist.description ?? '',
        cover_art: null,
    });

    const playlistTracks = playlist.tracks ?? [];
    const existingIds = new Set(playlistTracks.map((t) => t.id));
    const availableToAdd = allTracks.filter((t) => !existingIds.has(t.id));

    const submitEdit = (e: FormEvent) => {
        e.preventDefault();
        patch(`/playlists/${playlist.uuid}`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setData('cover_art', null);
                setEditing(false);
            },
        });
    };

    const removeTrack = (trackUuid: string) => {
        router.delete(`/playlists/${playlist.uuid}/tracks/${trackUuid}`, { preserveScroll: true });
    };

    const addTrack = (trackId: number) => {
        router.post(`/playlists/${playlist.uuid}/tracks`, { track_id: trackId }, { preserveScroll: true });
    };

    const deletePlaylist = () => {
        setDeleting(true);
        router.delete(`/playlists/${playlist.uuid}`, {
            onFinish: () => {
                setDeleting(false);
                setConfirmDeleteOpen(false);
            },
        });
    };

    return (
        <>
            <Head title={`${playlist.name} — mello`} />

            <div className="space-y-8">
                <div className="flex items-center justify-between">
                    <Link
                        href="/playlists"
                        className="text-xs font-medium text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-white"
                    >
                        ← Back to Playlists
                    </Link>
                    <div className="flex items-center gap-2">
                        {canUpdate && (
                            <button
                                type="button"
                                onClick={() => setEditing((v) => !v)}
                                className="rounded-lg bg-white/90 px-3 py-1.5 text-xs font-medium text-zinc-900 shadow-2xs hover:bg-white dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                            >
                                {editing ? 'Cancel Edit' : 'Edit Details'}
                            </button>
                        )}
                        {canDelete && (
                            <button
                                type="button"
                                onClick={() => setConfirmDeleteOpen(true)}
                                className="rounded-lg bg-red-500/12 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-500/20 dark:text-red-300"
                            >
                                Delete
                            </button>
                        )}
                    </div>
                </div>

                {/* Playlist Header */}
                <section className="rounded-2xl bg-white/90 p-6 shadow-xs dark:bg-[#0d0306]/85">
                    {editing ? (
                        <form onSubmit={submitEdit} className="space-y-3">
                            <div>
                                <label
                                    htmlFor="edit-name"
                                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    Playlist Name
                                </label>
                                <input
                                    id="edit-name"
                                    type="text"
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    className="w-full rounded-xl border border-red-200 bg-rose-50/50 px-3.5 py-2 text-sm text-zinc-900 focus:border-red-500 focus:outline-none dark:border-red-500/25 dark:bg-red-950/30 dark:text-white"
                                />
                                {errors.name && (
                                    <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{errors.name}</p>
                                )}
                            </div>
                            <div>
                                <label
                                    htmlFor="edit-desc"
                                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    Description
                                </label>
                                <textarea
                                    id="edit-desc"
                                    rows={2}
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    className="w-full rounded-xl border border-red-200 bg-rose-50/50 px-3.5 py-2 text-sm text-zinc-900 focus:border-red-500 focus:outline-none dark:border-red-500/25 dark:bg-red-950/30 dark:text-white"
                                />
                                {errors.description && (
                                    <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">
                                        {errors.description}
                                    </p>
                                )}
                            </div>
                            <CoverArtPicker
                                id="edit-playlist-cover"
                                file={data.cover_art}
                                existingUrl={playlist.art_path ? playlistArtworkUrl(playlist, 'cover') : null}
                                error={errors.cover_art}
                                onChange={(file, errMsg) => {
                                    clearErrors('cover_art');
                                    setData('cover_art', file);
                                    if (errMsg) setError('cover_art', errMsg);
                                }}
                            />
                            <button
                                type="submit"
                                disabled={processing}
                                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-red-600/25 hover:bg-red-500"
                            >
                                {processing ? 'Saving...' : 'Save Changes'}
                            </button>
                        </form>
                    ) : (
                        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                            {isVirtualLiked ? (
                                <div className="flex h-32 w-32 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 text-5xl text-white shadow-lg ring-1 ring-black/10 dark:ring-white/10">
                                    ♥
                                </div>
                            ) : (
                                <PlaylistArt
                                    playlist={playlist}
                                    variant="cover"
                                    priority
                                    className="h-32 w-32 shrink-0 rounded-2xl shadow-md"
                                />
                            )}
                            <div className="min-w-0 flex-1 space-y-2">
                                <div className="text-[11px] font-semibold tracking-wider text-red-600 uppercase dark:text-red-400">
                                    {isVirtualLiked
                                        ? 'Pinned Default Playlist'
                                        : isPublic
                                          ? 'For You · Curated Mix'
                                          : 'Personal Profile Playlist'}{' '}
                                    · {playlistTracks.length} {playlistTracks.length === 1 ? 'track' : 'tracks'}
                                </div>
                                <h1 className="truncate text-2xl font-bold text-zinc-950 sm:text-3xl dark:text-white">
                                    {playlist.name}
                                </h1>
                                {playlist.description && (
                                    <p className="text-sm text-zinc-600 dark:text-zinc-400">{playlist.description}</p>
                                )}
                                {playlistTracks.length > 0 && (
                                    <div className="pt-2">
                                        <button
                                            type="button"
                                            onClick={() => playTrack(playlistTracks[0], playlistTracks)}
                                            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-red-600 to-rose-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-red-600/30 hover:brightness-110"
                                        >
                                            <PlayIcon className="h-3.5 w-3.5" />
                                            <span>Stream Playlist</span>
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </section>

                {/* Playlist Tracks */}
                <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Tracks in Playlist</h2>
                    <div className="overflow-hidden rounded-2xl bg-white/90 shadow-xs dark:bg-[#0d0306]/85">
                        {playlistTracks.length === 0 ? (
                            <div className="p-8 text-center text-xs text-zinc-500">
                                {isVirtualLiked
                                    ? 'You have not liked any songs yet. Click ♥ on any track to save it here.'
                                    : 'This playlist has no tracks yet. Add tracks from the catalog below.'}
                            </div>
                        ) : (
                            <div className="divide-y divide-black/[0.04] dark:divide-white/[0.05]">
                                {playlistTracks.map((track, idx) => {
                                    const isCurrent = currentTrack?.id === track.id;
                                    return (
                                        <div
                                            key={track.id}
                                            className={`flex items-center gap-3.5 px-4 py-3 ${
                                                isCurrent
                                                    ? 'bg-red-600/10 dark:bg-red-600/20'
                                                    : 'hover:bg-rose-50/70 dark:hover:bg-red-950/30'
                                            }`}
                                        >
                                            <span className="w-5 text-center font-mono text-xs text-zinc-400 dark:text-zinc-500">
                                                {idx + 1}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    if (isCurrent) togglePlayPause();
                                                    else playTrack(track, playlistTracks);
                                                }}
                                                className="h-11 w-11 shrink-0 overflow-hidden rounded-lg"
                                            >
                                                <AlbumArt track={track} variant="thumb" className="h-full w-full" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => playTrack(track, playlistTracks)}
                                                className="min-w-0 flex-1 text-left"
                                            >
                                                <div
                                                    className={`truncate text-sm font-semibold ${
                                                        isCurrent
                                                            ? 'text-red-600 dark:text-red-300'
                                                            : 'text-zinc-950 dark:text-white'
                                                    }`}
                                                >
                                                    {track.title}
                                                </div>
                                                <div className="truncate text-xs text-red-600/80 dark:text-zinc-400">
                                                    {track.artist} · {track.album}
                                                </div>
                                            </button>
                                            <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
                                                {formatDuration(track.duration_seconds)}
                                            </span>
                                            {canUpdate && (
                                                <button
                                                    type="button"
                                                    onClick={() => removeTrack(track.uuid)}
                                                    className="rounded-lg bg-black/[0.04] px-2.5 py-1 text-xs text-zinc-700 hover:bg-red-500/12 hover:text-red-600 dark:bg-white/[0.06] dark:text-zinc-400 dark:hover:text-red-300"
                                                >
                                                    {isCurrent && isPlaying ? 'Remove' : 'Remove'}
                                                </button>
                                            )}
                                            {isVirtualLiked && (
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        void toggleLike(track).then(() =>
                                                            router.reload({ only: ['playlist'] }),
                                                        )
                                                    }
                                                    className="rounded-lg bg-red-500/12 px-2.5 py-1 text-xs font-medium text-red-600 hover:bg-red-500/20 dark:text-red-300"
                                                >
                                                    ♥ Unlike
                                                </button>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </section>

                {/* Add Tracks */}
                {canUpdate && availableToAdd.length > 0 && (
                    <section className="space-y-3">
                        <h2 className="text-sm font-semibold text-zinc-950 dark:text-white">Add More Tracks</h2>
                        <div className="grid gap-2.5 sm:grid-cols-2">
                            {availableToAdd.map((track) => (
                                <div
                                    key={track.id}
                                    className="flex items-center justify-between gap-3 rounded-xl bg-white/90 p-3 shadow-2xs dark:bg-[#0d0306]/85"
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <AlbumArt
                                            track={track}
                                            variant="thumb"
                                            className="h-10 w-10 shrink-0 rounded-lg"
                                        />
                                        <div className="min-w-0">
                                            <div className="truncate text-xs font-semibold text-zinc-950 dark:text-white">
                                                {track.title}
                                            </div>
                                            <div className="truncate text-[11px] text-red-600/80 dark:text-zinc-400">
                                                {track.artist}
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => addTrack(track.id)}
                                        className="shrink-0 rounded-lg bg-red-600/10 px-3 py-1.5 text-xs font-medium text-red-600 hover:bg-red-600/20 dark:bg-red-950/50 dark:text-red-300 dark:hover:bg-red-900/50"
                                    >
                                        + Add
                                    </button>
                                </div>
                            ))}
                        </div>
                    </section>
                )}
            </div>

            <ConfirmDialog
                open={confirmDeleteOpen}
                title={`Delete "${playlist.name}"?`}
                description="This playlist will be permanently deleted. Your audio tracks will remain in the library."
                confirmLabel="Delete Playlist"
                loading={deleting}
                onConfirm={deletePlaylist}
                onCancel={() => setConfirmDeleteOpen(false)}
            />
        </>
    );
}

PlaylistShow.layout = MusicShell;
