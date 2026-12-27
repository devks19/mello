import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { CreatePlaylistModal } from '../components/CreatePlaylistModal';
import { PlayerBar } from '../components/PlayerBar';
import { QueueSidebar } from '../components/QueueSidebar';
import { StreamInspector } from '../components/StreamInspector';
import { useAuth } from '../hooks/useAuth';
import { PlayerProvider, useChunkedPlayer } from '../hooks/useChunkedPlayer';
import { RecommendationProvider, useRecommendations } from '../hooks/useRecommendations';
import { useTheme } from '../hooks/useTheme';
import type { Playlist, Track } from '../types/music';

interface SharedMusicProps {
    [key: string]: unknown;
    playlists?: Playlist[];
    tracks?: Track[];
    allTracks?: Track[];
}

function ShellNavbar() {
    const { theme, toggleTheme } = useTheme();
    const { inspectorOpen, setInspectorOpen } = useChunkedPlayer();
    const { user, role, can } = useAuth();
    const showStreamLab = can('stream_lab.view');

    return (
        <header className="sticky top-0 z-30 border-b border-white/[0.06] bg-[#050507]/95 text-zinc-100 backdrop-blur-xl">
            <div className="flex h-14 items-center justify-between gap-4 px-4 sm:px-6">
                <Link href="/" className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-red-600/20 text-sm font-black text-red-400">
                        m
                    </div>
                    <div>
                        <div className="text-sm font-bold tracking-tight text-white">mello</div>
                    </div>
                </Link>

                <div className="flex items-center gap-2.5">
                    {showStreamLab && (
                        <button
                            type="button"
                            role="switch"
                            aria-checked={inspectorOpen}
                            aria-label="Toggle Stream Lab"
                            onClick={() => setInspectorOpen((v) => !v)}
                            className="inline-flex items-center gap-2 rounded-xl bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.1]"
                        >
                            <span>Stream Lab</span>
                            <span
                                className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                    inspectorOpen ? 'bg-red-500' : 'bg-zinc-700'
                                }`}
                            >
                                <span
                                    className={`inline-block h-3 w-3 transform rounded-full bg-black shadow transition-transform ${
                                        inspectorOpen ? 'translate-x-3.5' : 'translate-x-0.5'
                                    }`}
                                />
                            </span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={toggleTheme}
                        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                        aria-pressed={theme === 'dark'}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.1]"
                    >
                        {theme === 'dark' ? (
                            <>
                                <svg
                                    className="h-3.5 w-3.5 text-amber-400"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                >
                                    <circle cx="12" cy="12" r="4" />
                                    <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
                                </svg>
                                <span>Light</span>
                            </>
                        ) : (
                            <>
                                <svg
                                    className="h-3.5 w-3.5 text-red-400"
                                    viewBox="0 0 24 24"
                                    fill="none"
                                    stroke="currentColor"
                                    strokeWidth={2}
                                >
                                    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                                </svg>
                                <span>Dark</span>
                            </>
                        )}
                    </button>

                    {user ? (
                        <div className="flex items-center gap-2 rounded-xl bg-white/[0.06] py-1 pr-1 pl-2.5">
                            <div className="hidden text-right sm:block">
                                <div className="text-[11px] leading-tight font-semibold text-white">{user.name}</div>
                                <div className="font-mono text-[10px] leading-tight text-red-400">
                                    {role?.name ?? 'User'}
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => router.post('/logout')}
                                className="rounded-lg bg-white/[0.08] px-2.5 py-1 text-xs font-medium text-zinc-200 transition hover:bg-white/[0.14]"
                            >
                                Sign out
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-1.5">
                            <Link
                                href="/login"
                                className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-red-500"
                            >
                                Sign in
                            </Link>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
}

function SidebarPlaylists({ playlists, onCreateClick }: { playlists: Playlist[]; onCreateClick: () => void }) {
    const page = usePage<SharedMusicProps>();
    const { isAuthenticated, can } = useAuth();
    const { likedUuids } = useRecommendations();
    const canViewPlaylists = can('playlists.view');
    const canCreatePlaylists = isAuthenticated && can('playlists.create');

    if (!canViewPlaylists) return null;

    const likedActive = page.url === '/playlists/liked';

    return (
        <div className="mt-6 pt-4">
            <div className="mb-2 flex items-center justify-between px-2">
                <span className="text-[11px] font-semibold tracking-wider text-red-600/85 uppercase dark:text-red-400/80">
                    My Playlists
                </span>
                {canCreatePlaylists && (
                    <button
                        type="button"
                        onClick={onCreateClick}
                        className="rounded-md bg-red-600/10 px-2 py-0.5 text-xs font-medium text-red-600 transition hover:bg-red-600/20 dark:bg-red-500/15 dark:text-red-300 dark:hover:bg-red-500/25"
                    >
                        + New
                    </button>
                )}
            </div>

            <div className="space-y-1">
                {isAuthenticated && (
                    <Link
                        href="/playlists/liked"
                        className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                            likedActive
                                ? 'bg-red-600/12 font-semibold text-red-600 dark:bg-red-600/20 dark:text-red-300'
                                : 'text-zinc-900 hover:bg-red-500/[0.08] dark:text-zinc-200 dark:hover:bg-white/[0.05]'
                        }`}
                    >
                        <span className="flex items-center gap-2 truncate">
                            <span className="text-red-600 dark:text-red-400">♥</span>
                            <span className="truncate font-medium">Liked</span>
                        </span>
                        <span className="ml-2 shrink-0 rounded-full bg-red-600/12 px-1.5 py-0.5 font-mono text-[10px] text-red-600 dark:bg-red-500/20 dark:text-red-300">
                            {likedUuids.size}
                        </span>
                    </Link>
                )}

                {playlists.length === 0
                    ? !isAuthenticated && (
                          <p className="px-2 text-xs text-red-600/75 dark:text-zinc-500">
                              Sign in for personal playlists.
                          </p>
                      )
                    : playlists.map((playlist) => {
                          const active = page.url === `/playlists/${playlist.uuid}`;
                          const count = playlist.tracks_count ?? playlist.tracks?.length ?? 0;
                          return (
                              <Link
                                  key={playlist.id}
                                  href={`/playlists/${playlist.uuid}`}
                                  className={`flex items-center justify-between rounded-xl px-3 py-2 text-xs transition ${
                                      active
                                          ? 'bg-red-600/12 font-semibold text-red-600 dark:bg-red-600/20 dark:text-red-300'
                                          : 'text-zinc-900 hover:bg-red-500/[0.08] dark:text-zinc-300 dark:hover:bg-white/[0.05]'
                                  }`}
                              >
                                  <span className="truncate">{playlist.name}</span>
                                  <span className="ml-2 shrink-0 rounded-full bg-black/[0.05] px-1.5 py-0.5 font-mono text-[10px] text-red-700/80 dark:bg-white/[0.07] dark:text-red-300/80">
                                      {count}
                                  </span>
                              </Link>
                          );
                      })}
            </div>
        </div>
    );
}

export function MusicShell({ children }: { children: ReactNode }) {
    const page = usePage<SharedMusicProps>();
    const { isAuthenticated, can } = useAuth();
    const playlists = page.props.playlists ?? [];
    const availableTracks = page.props.tracks ?? page.props.allTracks ?? [];
    const toast = page.flash?.toast;

    const showAdminSettings = can('admin.access');
    const showStreamLab = can('stream_lab.view');
    const canViewLibrary = can('library.view');
    const canViewPlaylists = can('playlists.view');
    const canCreatePlaylists = isAuthenticated && can('playlists.create');

    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [visibleToast, setVisibleToast] = useState<string | null>(null);

    useEffect(() => {
        if (typeof toast !== 'string' || !toast) return;
        setVisibleToast(toast);
        const timer = window.setTimeout(() => setVisibleToast(null), 4000);
        return () => window.clearTimeout(timer);
    }, [toast]);

    const sidebarLinkClass = (active: boolean) =>
        `flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
            active
                ? 'bg-red-600/12 text-red-600 font-semibold dark:bg-red-600/20 dark:text-red-300'
                : 'text-zinc-900 hover:bg-red-500/[0.08] dark:text-zinc-300 dark:hover:bg-white/[0.05] dark:hover:text-white'
        }`;

    return (
        <PlayerProvider>
            <RecommendationProvider>
                <div className="flex min-h-screen flex-col bg-rose-50 text-zinc-950 transition-colors dark:bg-black dark:text-zinc-100">
                    <ShellNavbar />

                    <div className="flex flex-1 flex-col lg:flex-row">
                        {/* Fixed Left Sidebar (matches red theme in light mode, dark in dark mode) */}
                        <aside className="w-full shrink-0 border-b border-black/[0.05] bg-rose-50/85 p-4 text-zinc-900 backdrop-blur-xl transition-colors lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] lg:w-64 lg:self-start lg:overflow-y-auto lg:border-r lg:border-b-0 lg:pb-28 dark:border-white/[0.06] dark:bg-[#050507]/95 dark:text-zinc-100">
                            <nav aria-label="Sidebar navigation" className="space-y-1">
                                {canViewLibrary && (
                                    <Link
                                        href="/"
                                        className={sidebarLinkClass(page.url === '/' || page.url.startsWith('/?'))}
                                    >
                                        <span>♫</span>
                                        <span>Home</span>
                                    </Link>
                                )}
                                {canViewPlaylists && (
                                    <Link
                                        href="/playlists"
                                        className={sidebarLinkClass(
                                            page.url === '/playlists' || page.url.startsWith('/playlists/'),
                                        )}
                                    >
                                        <span>☰</span>
                                        <span>All Playlists</span>
                                    </Link>
                                )}
                                {showAdminSettings && (
                                    <Link href="/admin" className={sidebarLinkClass(page.url.startsWith('/admin'))}>
                                        <span>⚙</span>
                                        <span>Admin Settings</span>
                                    </Link>
                                )}
                                {isAuthenticated && !showAdminSettings && (
                                    <Link
                                        href="/settings"
                                        className={sidebarLinkClass(page.url.startsWith('/settings'))}
                                    >
                                        <span>⚙</span>
                                        <span>Settings</span>
                                    </Link>
                                )}
                            </nav>

                            <SidebarPlaylists playlists={playlists} onCreateClick={() => setCreateModalOpen(true)} />
                        </aside>

                        {/* Main Viewport: bold red-shaded black in dark mode, warm crimson-ivory in light mode */}
                        <main className="min-w-0 flex-1 bg-[radial-gradient(ellipse_at_top_left,_rgba(254,205,211,0.65),_rgba(255,241,242,0.88)_45%,_#fffafa_100%)] p-5 pb-28 text-zinc-900 sm:p-8 sm:pb-28 dark:bg-[radial-gradient(ellipse_at_top_left,_rgba(185,28,28,0.34),_rgba(127,29,29,0.16)_42%,_#050203_92%)] dark:text-zinc-100">
                            {children}
                        </main>

                        {visibleToast && (
                            <div
                                role="status"
                                className="fixed right-5 bottom-24 z-50 flex items-center gap-3 rounded-xl border border-red-500/40 bg-zinc-950/95 px-4 py-2.5 text-xs font-medium text-red-200 shadow-2xl backdrop-blur-md"
                            >
                                <span>{visibleToast}</span>
                                <button
                                    type="button"
                                    onClick={() => setVisibleToast(null)}
                                    aria-label="Dismiss notification"
                                    className="text-red-300/70 hover:text-white"
                                >
                                    ×
                                </button>
                            </div>
                        )}

                        {/* Live Stream & Artwork Cache Inspector (Admins / Testing roles only) */}
                        {showStreamLab && <StreamInspector tracks={availableTracks} />}

                        {/* Right Sidebar Auto-Recommended Queue (Normal users only) */}
                        <QueueSidebar />
                    </div>

                    <PlayerBar />

                    {canCreatePlaylists && (
                        <CreatePlaylistModal
                            open={createModalOpen}
                            onClose={() => setCreateModalOpen(false)}
                            tracks={availableTracks}
                        />
                    )}
                </div>
            </RecommendationProvider>
        </PlayerProvider>
    );
}

export default MusicShell;
