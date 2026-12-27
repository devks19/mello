import { Head, Link, router } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import { AdminSettingsLayout } from '../../components/AdminSettingsLayout';
import { useAuth } from '../../hooks/useAuth';
import MusicShell from '../../layouts/MusicShell';
import type { AuthUser, RoleRecord } from '../../types/music';

interface Props {
    users: AuthUser[];
    roles: RoleRecord[];
}

export default function AdminUsers({ users, roles }: Props) {
    const { can, user: currentUser } = useAuth();
    const canManage = can('roles.manage');

    const [search, setSearch] = useState('');
    const [roleFilter, setRoleFilter] = useState<string>('all');
    const [updatingUserId, setUpdatingUserId] = useState<number | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);

    const filteredUsers = useMemo(() => {
        const q = search.trim().toLowerCase();
        return users.filter((u) => {
            if (roleFilter !== 'all' && String(u.role_id ?? '') !== roleFilter) return false;
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                (u.role?.name.toLowerCase().includes(q) ?? false)
            );
        });
    }, [roleFilter, search, users]);

    const updateUserRole = (userId: number, roleId: number) => {
        if (!canManage || !roleId) return;
        setUpdatingUserId(userId);
        setErrorMessage(null);
        router.patch(
            `/admin/users/${userId}/role`,
            { role_id: roleId },
            {
                preserveScroll: true,
                onError: (errors) => {
                    const msg = (errors as Record<string, string>).role_id ?? 'Unable to update user role.';
                    setErrorMessage(msg);
                },
                onFinish: () => setUpdatingUserId(null),
            },
        );
    };

    const roleBadgeClass = (slug?: string) => {
        if (slug === 'admin') {
            return 'border-emerald-500/30 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
        }
        if (slug === 'moderator') {
            return 'border-cyan-500/30 bg-cyan-500/15 text-cyan-700 dark:text-cyan-300';
        }
        if (slug === 'user') {
            return 'border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300';
        }
        return 'border-violet-500/30 bg-violet-500/15 text-violet-700 dark:text-violet-300';
    };

    return (
        <>
            <Head title="Users — Admin Settings" />

            <AdminSettingsLayout
                title="Users & Role Assignments"
                subtitle="Browse registered accounts, filter by role, and assign users to built-in or customizable RBAC roles."
                sectionTitle="Users"
            >
                {/* Role Distribution Summary */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                        <div className="text-xs text-zinc-500 dark:text-zinc-400">Total Users</div>
                        <div className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">{users.length}</div>
                    </div>
                    {roles.slice(0, 3).map((r) => (
                        <div
                            key={r.id}
                            className="rounded-2xl border border-zinc-200/90 bg-white p-4 dark:border-zinc-800/80 dark:bg-zinc-950/70"
                        >
                            <div className="text-xs text-zinc-500 dark:text-zinc-400">{r.name}</div>
                            <div className="mt-1 text-2xl font-bold text-zinc-900 dark:text-white">
                                {r.users_count ?? 0}
                            </div>
                        </div>
                    ))}
                </div>

                {errorMessage && (
                    <div
                        role="alert"
                        className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300"
                    >
                        {errorMessage}
                    </div>
                )}

                {/* Search, Filter & Users Directory */}
                <section className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <input
                                type="search"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder="Search users by name or email..."
                                className="w-full rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs text-zinc-900 placeholder-zinc-400 focus:border-emerald-500 focus:outline-none sm:w-64 dark:border-zinc-800 dark:bg-zinc-900/80 dark:text-white dark:placeholder-zinc-500"
                            />
                            <select
                                aria-label="Filter users by role"
                                value={roleFilter}
                                onChange={(e) => setRoleFilter(e.target.value)}
                                className="rounded-xl border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-700 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                            >
                                <option value="all">All roles ({users.length})</option>
                                {roles.map((r) => (
                                    <option key={r.id} value={String(r.id)}>
                                        {r.name} ({r.users_count ?? 0})
                                    </option>
                                ))}
                            </select>
                        </div>

                        <Link
                            href="/admin/roles"
                            className="rounded-xl border border-zinc-200 bg-white px-3.5 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                        >
                            Customize Role Permissions →
                        </Link>
                    </div>

                    <div className="divide-y divide-zinc-200/70 overflow-hidden rounded-2xl border border-zinc-200/90 bg-white dark:divide-zinc-800/70 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                        {filteredUsers.length === 0 ? (
                            <div className="p-8 text-center text-xs text-zinc-500">
                                No users match your current filter.
                            </div>
                        ) : (
                            filteredUsers.map((u) => (
                                <div
                                    key={u.id}
                                    className="flex flex-wrap items-center justify-between gap-4 px-5 py-3.5 transition hover:bg-zinc-50 dark:hover:bg-zinc-900/40"
                                >
                                    <div className="flex min-w-0 items-center gap-3">
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-zinc-200 bg-zinc-100 text-xs font-bold text-zinc-700 uppercase dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200">
                                            {u.name.slice(0, 2)}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="truncate text-sm font-semibold text-zinc-900 dark:text-white">
                                                    {u.name}
                                                </span>
                                                <span
                                                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-medium ${roleBadgeClass(
                                                        u.role?.slug,
                                                    )}`}
                                                >
                                                    {u.role?.name ?? 'Unassigned'}
                                                </span>
                                                {currentUser?.id === u.id && (
                                                    <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                                                        You
                                                    </span>
                                                )}
                                            </div>
                                            <div className="truncate font-mono text-xs text-zinc-500 dark:text-zinc-400">
                                                {u.email}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2">
                                        <select
                                            aria-label={`Role for ${u.name}`}
                                            disabled={!canManage || updatingUserId === u.id}
                                            value={u.role_id ?? ''}
                                            onChange={(e) => updateUserRole(u.id, Number(e.target.value))}
                                            className="rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-800 focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                                        >
                                            {roles.map((r) => (
                                                <option key={r.id} value={r.id}>
                                                    {r.name} ({r.slug})
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </section>
            </AdminSettingsLayout>
        </>
    );
}

AdminUsers.layout = MusicShell;
