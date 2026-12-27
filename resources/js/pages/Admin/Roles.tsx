import { Head, Link, router, useForm } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { AdminSettingsLayout } from '../../components/AdminSettingsLayout';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { useAuth } from '../../hooks/useAuth';
import MusicShell from '../../layouts/MusicShell';
import type { PermissionItem, RoleRecord } from '../../types/music';

interface Props {
    roles: RoleRecord[];
    permissions: PermissionItem[];
}

export default function AdminRoles({ roles, permissions }: Props) {
    const { can } = useAuth();
    const canManage = can('roles.manage');

    const [selectedRoleId, setSelectedRoleId] = useState<number>(roles[0]?.id ?? 0);
    const [roleName, setRoleName] = useState('');
    const [roleDescription, setRoleDescription] = useState('');
    const [selectedPermIds, setSelectedPermIds] = useState<number[]>([]);
    const [savingRole, setSavingRole] = useState(false);
    const [saveErrors, setSaveErrors] = useState<Record<string, string>>({});

    const [createModalOpen, setCreateModalOpen] = useState(false);
    const [deletingRole, setDeletingRole] = useState<RoleRecord | null>(null);
    const [deletingLoading, setDeletingLoading] = useState(false);

    const createForm = useForm<{
        name: string;
        slug: string;
        description: string;
        permission_ids: number[];
    }>({
        name: '',
        slug: '',
        description: '',
        permission_ids: permissions
            .filter((p) => p.key === 'library.view' || p.key === 'tracks.stream' || p.key === 'playlists.view')
            .map((p) => p.id),
    });

    const selectedRole = useMemo(
        () => roles.find((r) => r.id === selectedRoleId) ?? roles[0] ?? null,
        [roles, selectedRoleId],
    );

    useEffect(() => {
        if (!selectedRole) return;
        setSelectedRoleId(selectedRole.id);
        setRoleName(selectedRole.name);
        setRoleDescription(selectedRole.description ?? '');
        setSelectedPermIds((selectedRole.permissions ?? []).map((p) => p.id));
        setSaveErrors({});
    }, [selectedRole]);

    const groupedPermissions = useMemo(() => {
        const groups = new Map<string, PermissionItem[]>();
        for (const p of permissions) {
            const list = groups.get(p.module) ?? [];
            list.push(p);
            groups.set(p.module, list);
        }
        return Array.from(groups.entries());
    }, [permissions]);

    const selectedPermSet = useMemo(() => new Set(selectedPermIds), [selectedPermIds]);

    const togglePerm = (id: number) => {
        if (!canManage) return;
        setSelectedPermIds((prev) => (prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]));
    };

    const toggleModule = (items: PermissionItem[]) => {
        if (!canManage) return;
        const ids = items.map((i) => i.id);
        const allChecked = ids.every((id) => selectedPermSet.has(id));
        if (allChecked) {
            const removeSet = new Set(ids);
            setSelectedPermIds((prev) => prev.filter((id) => !removeSet.has(id)));
        } else {
            const merged = new Set([...selectedPermIds, ...ids]);
            setSelectedPermIds(Array.from(merged));
        }
    };

    const saveSelectedRole = (e: FormEvent) => {
        e.preventDefault();
        if (!selectedRole || !canManage) return;

        setSavingRole(true);
        setSaveErrors({});
        router.patch(
            `/admin/roles/${selectedRole.id}`,
            {
                name: roleName,
                description: roleDescription,
                permission_ids: selectedPermIds,
            },
            {
                preserveScroll: true,
                onError: (errs) => setSaveErrors(errs as Record<string, string>),
                onFinish: () => setSavingRole(false),
            },
        );
    };

    const submitCreateRole = (e: FormEvent) => {
        e.preventDefault();
        createForm.post('/admin/roles', {
            preserveScroll: true,
            onSuccess: () => {
                setCreateModalOpen(false);
                createForm.reset();
            },
        });
    };

    const confirmDeleteRole = () => {
        if (!deletingRole) return;
        setDeletingLoading(true);
        router.delete(`/admin/roles/${deletingRole.id}`, {
            preserveScroll: true,
            onSuccess: () => {
                const next = roles.find((r) => r.id !== deletingRole.id);
                if (next) setSelectedRoleId(next.id);
            },
            onFinish: () => {
                setDeletingLoading(false);
                setDeletingRole(null);
            },
        });
    };

    return (
        <>
            <Head title="Roles & Permissions — Admin Settings" />

            <AdminSettingsLayout
                title="Roles & Permissions (RBAC)"
                subtitle="Customize module and feature permissions per role and create specialized roles (such as QA testers)."
                sectionTitle="Roles & Permissions"
            >
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-zinc-200/90 bg-white px-5 py-3.5 dark:border-zinc-800/80 dark:bg-zinc-950/70">
                    <p className="text-xs text-zinc-600 dark:text-zinc-400">
                        Assign accounts to roles from the dedicated{' '}
                        <strong className="text-zinc-900 dark:text-white">Users</strong> listing under Access Control.
                    </p>
                    <Link
                        href="/admin/users"
                        className="rounded-xl border border-zinc-200 bg-zinc-50 px-3.5 py-1.5 text-xs font-medium text-zinc-800 transition hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
                    >
                        Manage Users →
                    </Link>
                </div>
                <div className="grid gap-6 lg:grid-cols-12">
                    {/* Role Selector Column */}
                    <div className="space-y-3 lg:col-span-4">
                        <div className="flex items-center justify-between">
                            <h2 className="text-xs font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                                Roles ({roles.length})
                            </h2>
                            {canManage && (
                                <button
                                    type="button"
                                    onClick={() => setCreateModalOpen(true)}
                                    className="rounded-xl bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400"
                                >
                                    + New Role
                                </button>
                            )}
                        </div>

                        <div className="space-y-2">
                            {roles.map((role) => {
                                const active = selectedRole?.id === role.id;
                                const permCount = role.permissions?.length ?? 0;
                                return (
                                    <button
                                        key={role.id}
                                        type="button"
                                        onClick={() => setSelectedRoleId(role.id)}
                                        className={`w-full rounded-2xl border p-4 text-left transition ${
                                            active
                                                ? 'border-emerald-500/60 bg-emerald-500/10 ring-1 ring-emerald-500/20'
                                                : 'border-zinc-200/90 bg-white hover:border-zinc-300 dark:border-zinc-800/80 dark:bg-zinc-950/70 dark:hover:border-zinc-700'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-sm font-semibold text-zinc-900 dark:text-white">
                                                {role.name}
                                            </span>
                                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[10px] text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                                                {role.slug}
                                            </span>
                                        </div>
                                        <p className="mt-1 line-clamp-2 text-xs text-zinc-500 dark:text-zinc-400">
                                            {role.description || 'Custom permission profile'}
                                        </p>
                                        <div className="mt-2.5 flex items-center gap-2 text-[11px]">
                                            <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 font-mono text-emerald-700 dark:text-emerald-300">
                                                {permCount}/{permissions.length} permissions
                                            </span>
                                            <span className="text-zinc-500">{role.users_count ?? 0} users</span>
                                            {role.is_system && (
                                                <span className="ml-auto rounded border border-zinc-200 px-1.5 py-0.5 text-[10px] text-zinc-500 dark:border-zinc-800">
                                                    System
                                                </span>
                                            )}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Permission Matrix Editor */}
                    <div className="lg:col-span-8">
                        {selectedRole && (
                            <form
                                onSubmit={saveSelectedRole}
                                className="space-y-5 rounded-2xl border border-zinc-200/90 bg-white p-5 sm:p-6 dark:border-zinc-800/80 dark:bg-zinc-950/80"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-4 border-b border-zinc-200/80 pb-4 dark:border-zinc-800/80">
                                    <div>
                                        <div className="flex items-center gap-2">
                                            <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
                                                {selectedRole.name} Permissions
                                            </h2>
                                            <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[11px] text-zinc-600 dark:bg-zinc-900 dark:text-zinc-400">
                                                {selectedPermIds.length} active
                                            </span>
                                        </div>
                                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                                            Toggle individual capabilities across any module. Changes apply immediately
                                            across routes and UI visibility.
                                        </p>
                                    </div>

                                    {canManage && !selectedRole.is_system && (
                                        <button
                                            type="button"
                                            onClick={() => setDeletingRole(selectedRole)}
                                            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-500/20 dark:text-rose-300"
                                        >
                                            Delete Role
                                        </button>
                                    )}
                                </div>

                                {(saveErrors.permission_ids || saveErrors.name) && (
                                    <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-700 dark:text-rose-300">
                                        {saveErrors.permission_ids || saveErrors.name}
                                    </div>
                                )}

                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <label
                                            htmlFor="edit-role-name"
                                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                        >
                                            Role Display Name
                                        </label>
                                        <input
                                            id="edit-role-name"
                                            type="text"
                                            disabled={!canManage}
                                            value={roleName}
                                            onChange={(e) => setRoleName(e.target.value)}
                                            className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                        />
                                    </div>
                                    <div>
                                        <label
                                            htmlFor="edit-role-desc"
                                            className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                        >
                                            Description
                                        </label>
                                        <input
                                            id="edit-role-desc"
                                            type="text"
                                            disabled={!canManage}
                                            value={roleDescription}
                                            onChange={(e) => setRoleDescription(e.target.value)}
                                            className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none disabled:opacity-60 dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    {groupedPermissions.map(([moduleName, items]) => {
                                        const allChecked = items.every((i) => selectedPermSet.has(i.id));
                                        return (
                                            <div
                                                key={moduleName}
                                                className="rounded-xl border border-zinc-200/80 bg-zinc-50/70 p-4 dark:border-zinc-800/80 dark:bg-zinc-900/40"
                                            >
                                                <div className="mb-3 flex items-center justify-between">
                                                    <h3 className="text-xs font-semibold tracking-wider text-zinc-700 uppercase dark:text-zinc-300">
                                                        {moduleName}
                                                    </h3>
                                                    {canManage && (
                                                        <button
                                                            type="button"
                                                            onClick={() => toggleModule(items)}
                                                            className="text-[11px] font-medium text-emerald-700 hover:underline dark:text-emerald-400"
                                                        >
                                                            {allChecked ? 'Uncheck all' : 'Check all'}
                                                        </button>
                                                    )}
                                                </div>

                                                <div className="grid gap-2.5 sm:grid-cols-2">
                                                    {items.map((perm) => {
                                                        const checked = selectedPermSet.has(perm.id);
                                                        return (
                                                            <label
                                                                key={perm.id}
                                                                className={`flex cursor-pointer items-start gap-2.5 rounded-xl border p-3 transition ${
                                                                    checked
                                                                        ? 'border-emerald-500/40 bg-white dark:bg-zinc-950/90'
                                                                        : 'border-zinc-200/80 bg-white/60 opacity-80 dark:border-zinc-800/70 dark:bg-zinc-950/40'
                                                                }`}
                                                            >
                                                                <input
                                                                    type="checkbox"
                                                                    disabled={!canManage}
                                                                    checked={checked}
                                                                    onChange={() => togglePerm(perm.id)}
                                                                    className="mt-0.5 h-4 w-4 rounded border-zinc-300 accent-emerald-500"
                                                                />
                                                                <div className="min-w-0">
                                                                    <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                                                                        {perm.name}
                                                                    </div>
                                                                    <div className="font-mono text-[10px] text-emerald-700 dark:text-emerald-400">
                                                                        {perm.key}
                                                                    </div>
                                                                    <p className="mt-0.5 text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                                                                        {perm.description}
                                                                    </p>
                                                                </div>
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {canManage && (
                                    <div className="flex justify-end border-t border-zinc-200/80 pt-4 dark:border-zinc-800/80">
                                        <button
                                            type="submit"
                                            disabled={savingRole}
                                            className="rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                                        >
                                            {savingRole ? 'Saving...' : 'Save Role Permissions'}
                                        </button>
                                    </div>
                                )}
                            </form>
                        )}
                    </div>
                </div>
            </AdminSettingsLayout>

            {/* Create Custom Role Modal */}
            {createModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
                    <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950">
                        <div className="flex items-center justify-between">
                            <h2 className="text-base font-semibold text-zinc-900 dark:text-white">
                                Create Custom Role
                            </h2>
                            <button
                                type="button"
                                onClick={() => setCreateModalOpen(false)}
                                className="rounded-lg px-2 py-1 text-xs text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-900"
                            >
                                Close
                            </button>
                        </div>

                        <form onSubmit={submitCreateRole} className="mt-4 space-y-4">
                            <div className="grid gap-3 sm:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="new-role-name"
                                        className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                    >
                                        Role Name
                                    </label>
                                    <input
                                        id="new-role-name"
                                        type="text"
                                        value={createForm.data.name}
                                        onChange={(e) => createForm.setData('name', e.target.value)}
                                        placeholder="QA Tester"
                                        className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                    />
                                    {createForm.errors.name && (
                                        <p className="mt-1 text-xs text-rose-500">{createForm.errors.name}</p>
                                    )}
                                </div>
                                <div>
                                    <label
                                        htmlFor="new-role-slug"
                                        className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                    >
                                        Slug (optional)
                                    </label>
                                    <input
                                        id="new-role-slug"
                                        type="text"
                                        value={createForm.data.slug}
                                        onChange={(e) => createForm.setData('slug', e.target.value)}
                                        placeholder="qa-tester"
                                        className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                    />
                                    {createForm.errors.slug && (
                                        <p className="mt-1 text-xs text-rose-500">{createForm.errors.slug}</p>
                                    )}
                                </div>
                            </div>

                            <div>
                                <label
                                    htmlFor="new-role-desc"
                                    className="mb-1 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                                >
                                    Description
                                </label>
                                <input
                                    id="new-role-desc"
                                    type="text"
                                    value={createForm.data.description}
                                    onChange={(e) => createForm.setData('description', e.target.value)}
                                    placeholder="Allowed to inspect Stream Lab diagnostics without full catalog delete access."
                                    className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3 py-2 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                                />
                            </div>

                            <div className="space-y-2">
                                <div className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                                    Initial Permissions
                                </div>
                                <div className="grid max-h-56 gap-2 overflow-y-auto rounded-xl border border-zinc-200 p-3 sm:grid-cols-2 dark:border-zinc-800">
                                    {permissions.map((perm) => {
                                        const checked = createForm.data.permission_ids.includes(perm.id);
                                        return (
                                            <label key={perm.id} className="flex items-start gap-2 text-xs">
                                                <input
                                                    type="checkbox"
                                                    checked={checked}
                                                    onChange={() => {
                                                        const current = createForm.data.permission_ids;
                                                        createForm.setData(
                                                            'permission_ids',
                                                            checked
                                                                ? current.filter((id) => id !== perm.id)
                                                                : [...current, perm.id],
                                                        );
                                                    }}
                                                    className="mt-0.5 h-3.5 w-3.5 accent-emerald-500"
                                                />
                                                <span>
                                                    <span className="font-medium text-zinc-900 dark:text-white">
                                                        {perm.name}
                                                    </span>
                                                    <span className="block font-mono text-[10px] text-zinc-500">
                                                        {perm.key}
                                                    </span>
                                                </span>
                                            </label>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setCreateModalOpen(false)}
                                    className="rounded-xl border border-zinc-200 bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={createForm.processing}
                                    className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400 disabled:opacity-50"
                                >
                                    {createForm.processing ? 'Creating...' : 'Create Role'}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={deletingRole !== null}
                title={deletingRole ? `Delete "${deletingRole.name}"?` : 'Delete role?'}
                description="Users assigned to this role will be moved to the default User role automatically."
                confirmLabel="Delete Role"
                loading={deletingLoading}
                onConfirm={confirmDeleteRole}
                onCancel={() => setDeletingRole(null)}
            />
        </>
    );
}

AdminRoles.layout = MusicShell;
