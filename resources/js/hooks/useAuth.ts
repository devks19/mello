import { usePage } from '@inertiajs/react';
import { useCallback, useMemo } from 'react';
import type { AuthSharedProps } from '../types/music';

interface AuthPageProps {
    [key: string]: unknown;
    auth?: AuthSharedProps;
}

export function useAuth() {
    const page = usePage<AuthPageProps>();
    const auth = page.props.auth;
    const user = auth?.user ?? null;
    const role = auth?.role ?? null;
    const permissions = useMemo(() => auth?.permissions ?? [], [auth?.permissions]);

    const permissionSet = useMemo(() => new Set(permissions), [permissions]);

    const can = useCallback((permission: string) => permissionSet.has(permission), [permissionSet]);

    const canAny = useCallback((...perms: string[]) => perms.some((perm) => permissionSet.has(perm)), [permissionSet]);

    return {
        user,
        role,
        permissions,
        isAuthenticated: user !== null,
        can,
        canAny,
    };
}

export function readXSRFToken(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}
