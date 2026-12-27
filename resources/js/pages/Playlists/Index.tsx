import { Head, Link } from '@inertiajs/react';
import { useState } from 'react';
import { CreatePlaylistModal } from '../../components/CreatePlaylistModal';
import { ForYouPlaylistCard } from '../../components/ForYouPlaylistCard';
import { PlayIcon } from '../../components/Icons';
import { PlaylistArt } from '../../components/PlaylistArt';
import { useAuth } from '../../hooks/useAuth';
import { useChunkedPlayer } from '../../hooks/useChunkedPlayer';
import { useRecommendations } from '../../hooks/useRecommendations';
import MusicShell from '../../layouts/MusicShell';
import type { Playlist, Track } from '../../types/music';

interface Props {
    playlists: Playlist[];
    publicPlaylists?: Playlist[];
    tracks: Track[];
}

export default function PlaylistsIndex({ playlists, publicPlaylists = [], tracks }: Props) {
    const { isAuthenticated, can } = useAuth();
    const canCreatePlaylists = isAuthenticated && can('playlists.create');
    const canStream = can('tracks.stream');
    const { playTrack } = useChunkedPlayer();
    const { likedUuids } = useRecommendations();
    const [createModalOpen, setCreateModalOpen] = useState(false);

    return (
        <>
            <Head title="Playlists — mello" />

            <div className="space-y-10">
                {/* Personal Profile Playlists */}
                <section className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                        <div>
                            <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
                                My Playlists
                            </h1>
                            <p className="mt-1 text-sm text-red-600/85 dark:text-zinc-400">
                                Create, edit, and organize personal playlists linked exclusively to your profile.
                            </p>
                        </div>
                        {canCreatePlaylists ? (
                            <button
                                type="button"
                                onClick={() => setCreateModalOpen(true)}
                                className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-red-600/25 transition hover:bg-red-500"
                            >
                                + Create Playlist
                            </button>
                        ) : (
                            !isAuthenticated && (
                                <Link
                                    href="/login"
                                    className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-md shadow-red-600/25 transition hover:bg-red-500"
                                >
                                    Sign in to Create Playlists
                                </Link>
                            )
                        )}
                    </div>

                    {!isAuthenticated && playlists.length === 0 ? (
                        <div className="rounded-2xl bg-white/75 p-10 text-center shadow-2xs dark:bg-white/[0.03]">
                            <p className="text-sm text-zinc-700 dark:text-zinc-400">
                                Sign in to create and manage personal playlists on your profile.
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {isAuthenticated && (
                                <div className="group flex flex-col justify-between rounded-2xl bg-gradient-to-br from-rose-500/10 via-white to-white p-4 shadow-xs transition hover:shadow-md dark:from-rose-950/35 dark:via-[#0d0306] dark:to-[#0d0306]">
                                    <div>
                                        <div className="mb-4 flex items-center gap-3.5">
                                            <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-rose-500 to-red-600 text-2xl text-white shadow-sm">
                                                ♥
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <Link
                                                    href="/playlists/liked"
                                                    className="block truncate text-base font-semibold text-zinc-950 hover:text-red-600 dark:text-white dark:hover:text-red-300"
                                                >
                                                    Liked
                                                </Link>
                                                <div className="text-xs text-red-600 dark:text-red-300/80">
                                                    {likedUuids.size} {likedUuids.size === 1 ? 'track' : 'tracks'} ·
                                                    Pinned Default
                                                </div>
                                            </div>
                                        </div>

                                        <p className="line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                                            All songs you have liked across mello, pinned automatically on top.
                                        </p>
                                    </div>

                                    <div className="mt-5 flex items-center justify-between pt-3">
                                        <Link
                                            href="/playlists/liked"
                                            className="text-xs font-medium text-red-600 hover:text-red-700 dark:text-red-300 dark:hover:text-white"
                                        >
                                            Open Liked Songs →
                                        </Link>
                                    </div>
                                </div>
                            )}

                            {playlists.map((playlist) => {
                                const listTracks = playlist.tracks ?? [];
                                const count = playlist.tracks_count ?? listTracks.length;

                                return (
                                    <div
                                        key={playlist.id}
                                        className="group flex flex-col justify-between rounded-2xl bg-white/90 p-4 shadow-xs transition hover:shadow-md dark:bg-[#0d0306]/85"
                                    >
                                        <div>
                                            <div className="mb-4 flex items-center gap-3.5">
                                                <PlaylistArt
                                                    playlist={playlist}
                                                    variant="thumb"
                                                    className="h-16 w-16 shrink-0 rounded-xl"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <Link
                                                        href={`/playlists/${playlist.uuid}`}
                                                        className="block truncate text-base font-semibold text-zinc-950 hover:text-red-600 dark:text-white dark:hover:text-red-300"
                                                    >
                                                        {playlist.name}
                                                    </Link>
                                                    <div className="text-xs text-red-600/85 dark:text-red-300/80">
                                                        {count} {count === 1 ? 'track' : 'tracks'} · Personal
                                                    </div>
                                                </div>
                                            </div>

                                            <p className="line-clamp-2 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                                                {playlist.description || 'No description provided.'}
                                            </p>
                                        </div>

                                        <div className="mt-5 flex items-center justify-between pt-3">
                                            <Link
                                                href={`/playlists/${playlist.uuid}`}
                                                className="text-xs font-medium text-zinc-800 hover:text-red-600 dark:text-zinc-300 dark:hover:text-red-300"
                                            >
                                                Manage Playlist →
                                            </Link>
                                            {canStream && listTracks.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => playTrack(listTracks[0], listTracks)}
                                                    className="inline-flex items-center gap-1.5 rounded-lg bg-red-600/12 px-3 py-1 text-xs font-semibold text-red-600 hover:bg-red-600/20 dark:text-red-300"
                                                >
                                                    <PlayIcon className="h-3.5 w-3.5" />
                                                    <span>Play</span>
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* For You */}
                {publicPlaylists.length > 0 && (
                    <section className="space-y-4">
                        <div>
                            <h2 className="text-lg font-bold tracking-tight text-zinc-950 dark:text-white">For You</h2>
                            <p className="text-xs text-red-600/80 dark:text-zinc-400">
                                Featured mixes curated by mello Admins for all listeners.
                            </p>
                        </div>

                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                            {publicPlaylists.map((playlist) => (
                                <ForYouPlaylistCard
                                    key={playlist.id}
                                    playlist={playlist}
                                    canStream={canStream}
                                    onPlay={playTrack}
                                />
                            ))}
                        </div>
                    </section>
                )}
            </div>

            {canCreatePlaylists && (
                <CreatePlaylistModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} tracks={tracks} />
            )}
        </>
    );
}

PlaylistsIndex.layout = MusicShell;
