import { Head } from '@inertiajs/react';
import { AdminSettingsLayout } from '../../components/AdminSettingsLayout';
import MusicShell from '../../layouts/MusicShell';
import type { RecommendationAnalyticsSummary } from '../../types/recommendations';

interface SongPerformanceStat {
    track_uuid: string;
    title: string;
    artist: string;
    genre: string;
    plays: number;
    completions: number;
    skips: number;
    likes: number;
    avg_completion_pct: number;
    performance_score: number;
}

interface GenrePerformanceStat {
    genre: string;
    track_count: number;
    plays: number;
    completions: number;
    skips: number;
    likes: number;
    total_score: number;
}

interface TopTasteStat {
    category: string;
    name: string;
    listeners_count: number;
    avg_score: number;
    total_score: number;
}

interface TopSongStat {
    track_uuid: string;
    title: string;
    artist: string;
    genre: string;
    play_count: number;
    likes: number;
    saves: number;
    interaction_plays: number;
}

interface RecommendationPerformanceReport {
    songs_performed: SongPerformanceStat[];
    genres_performed: GenrePerformanceStat[];
    top_tastes: TopTasteStat[];
    top_songs: TopSongStat[];
}

interface Props {
    metrics: RecommendationAnalyticsSummary;
    report: RecommendationPerformanceReport;
}

function pct(val: number): string {
    return `${(val * 100).toFixed(1)}%`;
}

export default function AdminRecommendations({ metrics, report }: Props) {
    const songsPerformed = (report.songs_performed ?? []).slice(0, 5);
    const genresPerformed = (report.genres_performed ?? []).slice(0, 5);
    const topTastes = (report.top_tastes ?? []).slice(0, 5);
    const topSongs = (report.top_songs ?? []).slice(0, 5);

    const kpis = [
        {
            label: 'Impressions',
            value: metrics.impressions.toLocaleString(),
            sub: `CTR ${pct(metrics.click_through_rate)}`,
        },
        {
            label: 'Play Starts',
            value: metrics.play_starts.toLocaleString(),
            sub: `Conversion ${pct(metrics.recommendation_to_play_rate)}`,
        },
        {
            label: 'Completions',
            value: metrics.completions.toLocaleString(),
            sub: `Rate ${pct(metrics.completion_rate)}`,
        },
        {
            label: 'Skips (<10%)',
            value: metrics.skips.toLocaleString(),
            sub: `Skip rate ${pct(metrics.skip_rate)}`,
        },
    ];

    return (
        <>
            <Head title="Recommendation Performance — mello" />

            <AdminSettingsLayout
                title="Recommendation Performance"
                subtitle="Top 5 statistics across songs performed, genres performed, top listener tastes, and top songs."
                sectionTitle="Recommendation Performance"
            >
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {kpis.map((card) => (
                        <div
                            key={card.label}
                            className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-950/75"
                        >
                            <div className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
                                {card.label}
                            </div>
                            <div className="mt-1.5 text-2xl font-bold text-zinc-900 dark:text-white">{card.value}</div>
                            <div className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">{card.sub}</div>
                        </div>
                    ))}
                </div>

                <div className="grid gap-5 lg:grid-cols-2">
                    {/* Top 5 Songs Performed */}
                    <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-950/80">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                                Song Performed Statistics
                            </h2>
                            <span className="rounded-full bg-emerald-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                Top 5
                            </span>
                        </div>

                        {songsPerformed.length === 0 ? (
                            <p className="text-xs text-zinc-500">No song performance signals recorded yet.</p>
                        ) : (
                            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                                {songsPerformed.map((row, idx) => (
                                    <div
                                        key={row.track_uuid}
                                        className="flex items-center justify-between gap-3 py-2.5"
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span className="w-4 font-mono text-xs text-zinc-400">{idx + 1}</span>
                                            <div className="min-w-0">
                                                <div className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                                                    {row.title}
                                                </div>
                                                <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                                                    {row.artist} · {row.genre}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="shrink-0 text-right font-mono text-[11px]">
                                            <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                                                {row.performance_score.toFixed(1)} pts
                                            </div>
                                            <div className="text-[10px] text-zinc-500">
                                                {row.plays}p · {row.completions}c · {Math.round(row.avg_completion_pct)}
                                                %
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Top 5 Genres Performed */}
                    <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-950/80">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                                Genre Performed Statistics
                            </h2>
                            <span className="rounded-full bg-cyan-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-700 dark:text-cyan-300">
                                Top 5
                            </span>
                        </div>

                        {genresPerformed.length === 0 ? (
                            <p className="text-xs text-zinc-500">No genre performance signals recorded yet.</p>
                        ) : (
                            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                                {genresPerformed.map((row, idx) => (
                                    <div key={row.genre} className="flex items-center justify-between gap-3 py-2.5">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span className="w-4 font-mono text-xs text-zinc-400">{idx + 1}</span>
                                            <div className="min-w-0">
                                                <div className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                                                    {row.genre}
                                                </div>
                                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                                    {row.track_count} tracks · {row.likes} likes · {row.skips} skips
                                                </div>
                                            </div>
                                        </div>
                                        <div className="shrink-0 text-right font-mono text-[11px]">
                                            <div className="font-semibold text-cyan-700 dark:text-cyan-300">
                                                {row.total_score.toFixed(1)} pts
                                            </div>
                                            <div className="text-[10px] text-zinc-500">
                                                {row.plays} plays · {row.completions} done
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Top 5 Tastes */}
                    <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-950/80">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Top Taste</h2>
                            <span className="rounded-full bg-violet-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-violet-700 dark:text-violet-300">
                                Top 5
                            </span>
                        </div>

                        {topTastes.length === 0 ? (
                            <p className="text-xs text-zinc-500">No aggregated user taste profiles computed yet.</p>
                        ) : (
                            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                                {topTastes.map((row, idx) => (
                                    <div
                                        key={`${row.category}:${row.name}`}
                                        className="flex items-center justify-between gap-3 py-2.5"
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span className="w-4 font-mono text-xs text-zinc-400">{idx + 1}</span>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                                                        {row.name}
                                                    </span>
                                                    <span className="rounded-md bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                                                        {row.category}
                                                    </span>
                                                </div>
                                                <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                                                    {row.listeners_count}{' '}
                                                    {row.listeners_count === 1 ? 'listener' : 'listeners'} · avg
                                                    affinity {Math.round(row.avg_score * 100)}%
                                                </div>
                                            </div>
                                        </div>
                                        <div className="shrink-0 font-mono text-xs font-semibold text-violet-700 dark:text-violet-300">
                                            {row.total_score.toFixed(1)}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    {/* Top 5 Songs */}
                    <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 dark:border-zinc-800/80 dark:bg-zinc-950/80">
                        <div className="mb-3 flex items-center justify-between">
                            <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Top Songs</h2>
                            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                                Top 5
                            </span>
                        </div>

                        {topSongs.length === 0 ? (
                            <p className="text-xs text-zinc-500">No published songs available yet.</p>
                        ) : (
                            <div className="divide-y divide-zinc-200/70 dark:divide-zinc-800/70">
                                {topSongs.map((row, idx) => (
                                    <div
                                        key={row.track_uuid}
                                        className="flex items-center justify-between gap-3 py-2.5"
                                    >
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <span className="w-4 font-mono text-xs text-zinc-400">{idx + 1}</span>
                                            <div className="min-w-0">
                                                <div className="truncate text-xs font-semibold text-zinc-900 dark:text-white">
                                                    {row.title}
                                                </div>
                                                <div className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                                                    {row.artist} · {row.genre}
                                                </div>
                                            </div>
                                        </div>
                                        <div className="shrink-0 text-right font-mono text-[11px]">
                                            <div className="font-semibold text-zinc-900 dark:text-white">
                                                {row.play_count} {row.play_count === 1 ? 'listener' : 'listeners'}
                                            </div>
                                            <div className="text-[10px] text-zinc-500">
                                                ♥ {row.likes} · ★ {row.saves}
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>
            </AdminSettingsLayout>
        </>
    );
}

AdminRecommendations.layout = MusicShell;
