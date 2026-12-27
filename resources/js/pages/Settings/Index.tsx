import { Head } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { useAuth } from '../../hooks/useAuth';
import { useChunkedPlayer } from '../../hooks/useChunkedPlayer';
import { useRecommendations } from '../../hooks/useRecommendations';
import MusicShell from '../../layouts/MusicShell';

interface Props {
    genres: string[];
}

export default function SettingsIndex({ genres }: Props) {
    const { user, can } = useAuth();
    const canStream = can('tracks.stream');
    const { playTrack } = useChunkedPlayer();
    const { taste, tasteLoading, updateOnboarding, refreshRecommendations } = useRecommendations();

    const [selectedGenres, setSelectedGenres] = useState<string[]>([]);
    const [saving, setSaving] = useState(false);
    const [savedMessage, setSavedMessage] = useState<string | null>(null);

    useEffect(() => {
        if (taste?.onboarding_genres) {
            setSelectedGenres(taste.onboarding_genres);
        }
    }, [taste?.onboarding_genres]);

    const toggleGenreChip = (genre: string) => {
        setSavedMessage(null);
        setSelectedGenres((prev) => (prev.includes(genre) ? prev.filter((item) => item !== genre) : [...prev, genre]));
    };

    const handleSaveGenres = async () => {
        setSaving(true);
        setSavedMessage(null);
        try {
            await updateOnboarding(selectedGenres);
            setSavedMessage('Preferred genres saved. Your recommendation feed has been recalibrated.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <>
            <Head title="Settings — mello" />

            <div className="space-y-8">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl dark:text-white">
                            Settings &amp; Personalization
                        </h1>
                        <p className="mt-1 text-sm text-red-600/85 dark:text-zinc-400">
                            Customize your preferred genres and inspect how mello models your listening taste
                            {user ? ` for ${user.name}` : ''}.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => void refreshRecommendations()}
                        disabled={tasteLoading}
                        className="rounded-xl bg-white/90 px-4 py-2 text-xs font-medium text-zinc-900 shadow-2xs transition hover:bg-white disabled:opacity-50 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                        {tasteLoading ? 'Refreshing...' : 'Refresh Profile'}
                    </button>
                </div>

                {/* Tune Genres */}
                <section className="rounded-2xl bg-white/90 p-6 shadow-xs dark:bg-[#0d0306]/85">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                        <div>
                            <h2 className="text-base font-semibold text-zinc-950 dark:text-white">Tune Genres</h2>
                            <p className="mt-1 text-xs text-red-600/80 dark:text-zinc-400">
                                Pick the genres you enjoy most. These seed your cold-start feed and refine ongoing
                                recommendations as you play, like, save, or skip songs.
                            </p>
                        </div>
                        <button
                            type="button"
                            disabled={saving}
                            onClick={() => void handleSaveGenres()}
                            className="rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white shadow-xs shadow-red-600/20 transition hover:bg-red-500 disabled:opacity-50"
                        >
                            {saving ? 'Saving...' : 'Save Preferences'}
                        </button>
                    </div>

                    {savedMessage && (
                        <div className="mt-4 rounded-xl bg-red-500/10 px-4 py-2.5 text-xs text-red-600 dark:text-red-200">
                            {savedMessage}
                        </div>
                    )}

                    {genres.length === 0 ? (
                        <p className="mt-4 text-xs text-zinc-500">No genres configured in the catalog yet.</p>
                    ) : (
                        <div className="mt-4 flex flex-wrap gap-2">
                            {genres.map((genre) => {
                                const selected = selectedGenres.includes(genre);
                                return (
                                    <button
                                        key={genre}
                                        type="button"
                                        onClick={() => toggleGenreChip(genre)}
                                        className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                                            selected
                                                ? 'bg-red-600 text-white shadow-xs shadow-red-600/20'
                                                : 'bg-rose-50/90 text-zinc-900 hover:bg-rose-100/80 dark:bg-red-950/35 dark:text-zinc-300 dark:hover:bg-red-950/60'
                                        }`}
                                    >
                                        {selected ? `✓ ${genre}` : genre}
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* Taste Profile */}
                <section className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <h2 className="text-base font-semibold text-zinc-950 dark:text-white">
                                Your Taste Profile
                            </h2>
                            <p className="text-xs text-red-600/80 dark:text-zinc-400">
                                Real-time weighted listening affinity computed from completions, likes, saves, playlist
                                additions, and skips with time decay.
                            </p>
                        </div>
                        {taste && (
                            <span className="rounded-full bg-red-500/12 px-3 py-1 text-[11px] font-semibold text-red-600 dark:text-red-300">
                                {taste.is_cold_start ? 'Cold-Start Mode' : 'Adaptive Profile Active'}
                            </span>
                        )}
                    </div>

                    {tasteLoading && !taste ? (
                        <div className="grid gap-4 lg:grid-cols-3">
                            {Array.from({ length: 3 }).map((_, i) => (
                                <div
                                    key={i}
                                    className="h-44 animate-pulse rounded-2xl bg-rose-200/60 dark:bg-red-950/35"
                                />
                            ))}
                        </div>
                    ) : taste ? (
                        <div className="grid gap-4 lg:grid-cols-3">
                            <div className="space-y-3 rounded-2xl bg-white/90 p-5 shadow-xs dark:bg-[#0d0306]/85">
                                <div className="text-xs font-semibold tracking-wider text-red-600/85 uppercase dark:text-red-400/85">
                                    Top Genres
                                </div>
                                {taste.top_genres.length === 0 ? (
                                    <p className="text-xs text-zinc-500">
                                        Listen to or like a few songs to build your genre curve.
                                    </p>
                                ) : (
                                    <div className="space-y-2.5">
                                        {taste.top_genres.slice(0, 6).map((g) => (
                                            <div key={g.genre} className="space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-medium text-zinc-950 dark:text-white">
                                                        {g.genre}
                                                    </span>
                                                    <span className="font-mono text-[11px] text-red-600 dark:text-red-400">
                                                        {Math.round(g.normalized_score * 100)}%
                                                    </span>
                                                </div>
                                                <div className="h-1.5 overflow-hidden rounded-full bg-rose-100 dark:bg-red-950/50">
                                                    <div
                                                        className="h-full rounded-full bg-gradient-to-r from-red-600 to-rose-500"
                                                        style={{
                                                            width: `${Math.max(8, Math.round(g.normalized_score * 100))}%`,
                                                        }}
                                                    />
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-3 rounded-2xl bg-white/90 p-5 shadow-xs dark:bg-[#0d0306]/85">
                                <div className="text-xs font-semibold tracking-wider text-red-600/85 uppercase dark:text-red-400/85">
                                    Top Artists
                                </div>
                                {taste.top_artists.length === 0 ? (
                                    <p className="text-xs text-zinc-500">No dominant artist signal recorded yet.</p>
                                ) : (
                                    <div className="flex flex-wrap gap-2">
                                        {taste.top_artists.slice(0, 10).map((a) => (
                                            <span
                                                key={a.artist}
                                                className="rounded-xl bg-rose-50/90 px-2.5 py-1 text-xs text-zinc-950 dark:bg-red-950/35 dark:text-zinc-200"
                                            >
                                                {a.artist}{' '}
                                                <span className="font-mono text-[10px] text-red-600 dark:text-red-400">
                                                    {Math.round(a.normalized_score * 100)}%
                                                </span>
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-3 rounded-2xl bg-white/90 p-5 shadow-xs dark:bg-[#0d0306]/85">
                                <div className="text-xs font-semibold tracking-wider text-red-600/85 uppercase dark:text-red-400/85">
                                    Signal Summary
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    <div className="rounded-xl bg-rose-50/90 p-3 text-center dark:bg-red-950/30">
                                        <div className="text-lg font-bold text-zinc-950 dark:text-white">
                                            {taste.total_plays}
                                        </div>
                                        <div className="text-[11px] text-red-600/80 dark:text-red-400/80">Plays</div>
                                    </div>
                                    <div className="rounded-xl bg-rose-50/90 p-3 text-center dark:bg-red-950/30">
                                        <div className="text-lg font-bold text-zinc-950 dark:text-white">
                                            {taste.liked_tracks_count}
                                        </div>
                                        <div className="text-[11px] text-red-600/80 dark:text-red-400/80">Liked</div>
                                    </div>
                                    <div className="rounded-xl bg-rose-50/90 p-3 text-center dark:bg-red-950/30">
                                        <div className="text-lg font-bold text-zinc-950 dark:text-white">
                                            {taste.saved_tracks_count}
                                        </div>
                                        <div className="text-[11px] text-red-600/80 dark:text-red-400/80">Saved</div>
                                    </div>
                                </div>

                                {taste.top_tracks.length > 0 && (
                                    <div className="space-y-1.5 pt-1">
                                        <div className="text-[11px] font-medium text-red-600/80 dark:text-red-400/80">
                                            Most Resonant Tracks
                                        </div>
                                        <div className="flex flex-wrap gap-1.5">
                                            {taste.top_tracks.slice(0, 5).map((t) => (
                                                <button
                                                    key={t.uuid}
                                                    type="button"
                                                    onClick={() => canStream && playTrack(t, taste.top_tracks)}
                                                    className="max-w-full truncate rounded-lg bg-red-600/12 px-2.5 py-1 text-[11px] font-medium text-red-600 hover:bg-red-600/20 dark:text-red-300"
                                                >
                                                    ♫ {t.title}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : null}
                </section>
            </div>
        </>
    );
}

SettingsIndex.layout = MusicShell;
