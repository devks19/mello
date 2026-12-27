import { Head, Link, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import type { FormEvent } from 'react';
import { AdminSettingsLayout } from '../../components/AdminSettingsLayout';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../hooks/useAuth';
import MusicShell from '../../layouts/MusicShell';
import type { Genre } from '../../types/music';

interface Props {
    genres: Genre[];
    trackCounts: Record<string, number>;
}

export default function AdminGenres({ genres, trackCounts }: Props) {
    const { can } = useAuth();
    const canManage = can('genres.manage');

    const [editingGenre, setEditingGenre] = useState<Genre | null>(null);
    const [editName, setEditName] = useState('');
    const [editDesc, setEditDesc] = useState('');
    const [editSaving, setEditSaving] = useState(false);
    const [editError, setEditError] = useState<string | null>(null);

    const [deletingGenre, setDeletingGenre] = useState<Genre | null>(null);
    const [deleteLoading, setDeleteLoading] = useState(false);

    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        name: '',
        description: '',
    });

    const submitCreate = (e: FormEvent) => {
        e.preventDefault();
        if (!canManage) return;
        post('/admin/genres', {
            preserveScroll: true,
            onSuccess: () => reset(),
        });
    };

    const startEdit = (g: Genre) => {
        setEditingGenre(g);
        setEditName(g.name);
        setEditDesc(g.description ?? '');
        setEditError(null);
    };

    const submitEdit = (e: FormEvent) => {
        e.preventDefault();
        if (!editingGenre || !canManage) return;
        setEditSaving(true);
        setEditError(null);
        router.patch(
            `/admin/genres/${editingGenre.id}`,
            { name: editName, description: editDesc },
            {
                preserveScroll: true,
                onSuccess: () => setEditingGenre(null),
                onError: (errs) => setEditError((errs as Record<string, string>).name ?? 'Unable to save genre.'),
                onFinish: () => setEditSaving(false),
            },
        );
    };

    const confirmDelete = () => {
        if (!deletingGenre) return;
        setDeleteLoading(true);
        router.delete(`/admin/genres/${deletingGenre.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleteLoading(false);
                setDeletingGenre(null);
            },
        });
    };

    return (
        <>
            <Head title="Customizing Genres — Admin Settings" />

            <AdminSettingsLayout
                title="Customizing Genres"
                subtitle="Configure catalog genres that dynamically populate the Track Uploads and Edit Track dropdowns."
                sectionTitle="Genres"
            >
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white px-5 py-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        Renaming a genre updates existing tracks automatically and refreshes the upload dropdown.
                    </p>
                    <Link
                        href="/admin/uploads"
                        className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-1.5 text-xs font-medium text-zinc-800 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                        Go to Track Uploads →
                    </Link>
                </div>

                {canManage && (
                    <section className="rounded-2xl border border-zinc-200/90 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-zinc-950/80">
                        <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">Add Genre</h2>
                        <form onSubmit={submitCreate} className="mt-4 grid gap-4 sm:grid-cols-12">
                            <div className="sm:col-span-4">
                                <label
                                    htmlFor="genre-name"
                                    className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    Genre Name <span className="text-rose-500">*</span>
                                </label>
                                <input
                                    id="genre-name"
                                    type="text"
                                    value={data.name}
                                    onChange={(e) => {
                                        clearErrors('name');
                                        setData('name', e.target.value);
                                    }}
                                    placeholder="e.g. Melodic Techno"
                                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                />
                                {errors.name && <p className="mt-1 text-xs text-rose-500">{errors.name}</p>}
                            </div>

                            <div className="sm:col-span-6">
                                <label
                                    htmlFor="genre-desc"
                                    className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    Description (optional)
                                </label>
                                <input
                                    id="genre-desc"
                                    type="text"
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    placeholder="Short style description..."
                                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                />
                            </div>

                            <div className="flex items-end sm:col-span-2">
                                <button
                                    type="submit"
                                    disabled={processing}
                                    className="w-full rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                                >
                                    {processing ? 'Adding...' : '+ Add Genre'}
                                </button>
                            </div>
                        </form>
                    </section>
                )}

                <section className="space-y-3">
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-white">
                        Configured Genres ({genres.length})
                    </h2>

                    <div className="divide-y divide-zinc-200/70 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:divide-zinc-800/70 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                        {genres.map((genre) => {
                            const count = trackCounts[genre.name] ?? 0;
                            const isEditing = editingGenre?.id === genre.id;

                            return (
                                <div key={genre.id} className="px-5 py-4">
                                    {isEditing ? (
                                        <form onSubmit={submitEdit} className="flex flex-wrap items-center gap-3">
                                            <input
                                                type="text"
                                                value={editName}
                                                onChange={(e) => setEditName(e.target.value)}
                                                className="w-48 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                            />
                                            <input
                                                type="text"
                                                value={editDesc}
                                                onChange={(e) => setEditDesc(e.target.value)}
                                                placeholder="Description..."
                                                className="min-w-48 flex-1 rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                            />
                                            <button
                                                type="submit"
                                                disabled={editSaving}
                                                className="rounded-xl bg-emerald-500 px-3.5 py-1.5 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                                            >
                                                {editSaving ? 'Saving...' : 'Save'}
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setEditingGenre(null)}
                                                className="rounded-xl border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 dark:border-zinc-800 dark:text-zinc-300"
                                            >
                                                Cancel
                                            </button>
                                            {editError && <p className="w-full text-xs text-rose-500">{editError}</p>}
                                        </form>
                                    ) : (
                                        <div className="flex flex-wrap items-center justify-between gap-4">
                                            <div className="min-w-0 flex-1">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                                                        {genre.name}
                                                    </span>
                                                    <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                                                        {genre.slug}
                                                    </span>
                                                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] text-emerald-700 dark:text-emerald-300">
                                                        {count} {count === 1 ? 'track' : 'tracks'}
                                                    </span>
                                                </div>
                                                {genre.description && (
                                                    <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                                                        {genre.description}
                                                    </p>
                                                )}
                                            </div>

                                            {canManage && (
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => startEdit(genre)}
                                                        className="rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                                                    >
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setDeletingGenre(genre)}
                                                        className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                                                    >
                                                        Delete
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </section>
            </AdminSettingsLayout>

            <ConfirmDialog
                open={deletingGenre !== null}
                title={deletingGenre ? `Delete "${deletingGenre.name}"?` : 'Delete genre?'}
                description="This removes the genre from the track upload dropdown. Existing tracks keep their current label until edited."
                confirmLabel="Delete Genre"
                loading={deleteLoading}
                onConfirm={confirmDelete}
                onCancel={() => setDeletingGenre(null)}
            />
        </>
    );
}

AdminGenres.layout = MusicShell;
