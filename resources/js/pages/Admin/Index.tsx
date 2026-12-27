import { Head, Link } from '@inertiajs/react';
import { AdminSettingsLayout } from '../../components/AdminSettingsLayout';
import { ADMIN_SECTIONS } from '../../config/adminSections';
import { useAuth } from '../../hooks/useAuth';
import MusicShell from '../../layouts/MusicShell';
import { formatBytes } from '../../types/music';
import type { Playlist, Track } from '../../types/music';

interface AdminStats {
    tracks_count: number;
    playlists_count: number;
    public_playlists_count?: number;
    genres_count?: number;
    total_audio_bytes: number;
    avg_buffer_seconds: number;
    custom_artwork_count: number;
    roles_count?: number;
    users_count?: number;
}

interface Props {
    stats?: AdminStats;
    tracks?: Track[];
    playlists?: Playlist[];
}

export default function AdminIndex({ stats, tracks = [], playlists = [] }: Props) {
    const { canAny } = useAuth();
    const safeStats: AdminStats = stats ?? {
        tracks_count: tracks.length,
        playlists_count: playlists.length,
        total_audio_bytes: tracks.reduce((sum, t) => sum + (t.file_size || 0), 0),
        avg_buffer_seconds:
            tracks.length > 0
                ? Math.max(1, Math.round(tracks.reduce((sum, t) => sum + (t.buffer_seconds || 2), 0) / tracks.length))
                : 2,
        custom_artwork_count: tracks.filter((t) => Boolean(t.art_path)).length,
        roles_count: 3,
        users_count: 0,
    };

    const visibleSections = ADMIN_SECTIONS.filter((s) => canAny(...s.permissions));
    const categories = Array.from(new Set(visibleSections.map((s) => s.category)));

    const getBadge = (id: string) => {
        if (id === 'uploads') return `${safeStats.tracks_count} tracks · ${safeStats.avg_buffer_seconds}s avg buffer`;
        if (id === 'genres') return `${safeStats.genres_count ?? 0} genres · Dynamic upload select`;
        if (id === 'public-playlists') return `${safeStats.public_playlists_count ?? 0} featured on Home Feed`;
        if (id === 'artwork') return `${safeStats.custom_artwork_count} custom covers · 96px & 400px`;
        if (id === 'roles') return `${safeStats.roles_count ?? 3} roles · Permission matrix`;
        if (id === 'users') return `${safeStats.users_count ?? 0} users · Role assignments`;
        return 'Configured';
    };

    return (
        <>
            <Head title="Admin Settings — mello" />

            <AdminSettingsLayout
                title="Admin Settings"
                subtitle="Configure catalog ingestion, per-song chunk buffer periods, and cached media pipelines from one place."
            >
                {/* Overview Metrics */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Catalog Tracks</div>
                        <div className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
                            {safeStats.tracks_count}
                        </div>
                    </div>
                    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Stored Audio</div>
                        <div className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
                            {formatBytes(safeStats.total_audio_bytes)}
                        </div>
                    </div>
                    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Avg Chunk Buffer</div>
                        <div className="mt-1 text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                            {safeStats.avg_buffer_seconds}s
                        </div>
                    </div>
                    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Playlists</div>
                        <div className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
                            {safeStats.playlists_count}
                        </div>
                    </div>
                </div>

                {/* Categorized Settings Directory */}
                <div className="space-y-6">
                    {categories.map((category) => {
                        const items = visibleSections.filter((s) => s.category === category);
                        return (
                            <section key={category} className="space-y-2.5">
                                <h2 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                                    {category}
                                </h2>

                                <div className="divide-y divide-zinc-200/80 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:divide-zinc-800/70 dark:border-zinc-800/80 dark:bg-zinc-950/80">
                                    {items.map((item) => (
                                        <Link
                                            key={item.id}
                                            href={item.href}
                                            className="group flex flex-col justify-between gap-4 p-5 transition hover:bg-zinc-50 sm:flex-row sm:items-center dark:hover:bg-zinc-900/60"
                                        >
                                            <div className="flex items-start gap-4">
                                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 text-lg text-emerald-600 transition group-hover:border-emerald-500/40 group-hover:bg-emerald-500/10 dark:border-zinc-800 dark:bg-zinc-900 dark:text-emerald-400">
                                                    {item.icon}
                                                </div>
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2.5">
                                                        <h3 className="text-sm font-semibold text-zinc-900 group-hover:text-emerald-700 dark:text-white dark:group-hover:text-emerald-300">
                                                            {item.title}
                                                        </h3>
                                                        <span className="rounded-full border border-zinc-200 bg-zinc-100 px-2.5 py-0.5 font-mono text-[11px] text-zinc-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400">
                                                            {getBadge(item.id)}
                                                        </span>
                                                    </div>
                                                    <p className="mt-1 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                                                        {item.description}
                                                    </p>
                                                </div>
                                            </div>

                                            <span className="shrink-0 self-end rounded-xl border border-zinc-200 bg-zinc-100 px-3.5 py-2 text-xs font-medium text-zinc-800 transition group-hover:border-emerald-500/40 group-hover:bg-emerald-500 group-hover:text-zinc-950 sm:self-center dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                                                Manage →
                                            </span>
                                        </Link>
                                    ))}
                                </div>
                            </section>
                        );
                    })}
                </div>
            </AdminSettingsLayout>
        </>
    );
}

AdminIndex.layout = MusicShell;
