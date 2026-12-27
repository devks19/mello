import { Link, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ADMIN_SECTIONS } from '../config/adminSections';
import { useAuth } from '../hooks/useAuth';

interface AdminSettingsLayoutProps {
    title: string;
    subtitle: string;
    sectionTitle?: string;
    children: ReactNode;
}

interface NavTabItem {
    id: string;
    label: string;
    href: string;
    icon?: string;
    active: boolean;
}

const MAX_VISIBLE_TABS = 4;

export function AdminSettingsLayout({ title, subtitle, sectionTitle, children }: AdminSettingsLayoutProps) {
    const { url } = usePage();
    const { canAny } = useAuth();
    const [overflowOpen, setOverflowOpen] = useState(false);
    const overflowRef = useRef<HTMLDivElement | null>(null);

    const visibleSections = useMemo(() => ADMIN_SECTIONS.filter((s) => canAny(...s.permissions)), [canAny]);

    const { primaryTabs, overflowTabs } = useMemo(() => {
        const allTabs: NavTabItem[] = [
            { id: 'all', label: 'All Settings', href: '/admin', active: url === '/admin' },
            ...visibleSections.map((s) => ({
                id: s.id,
                label: s.shortTitle,
                href: s.href,
                icon: s.icon,
                active: url.startsWith(s.href),
            })),
        ];

        if (allTabs.length <= MAX_VISIBLE_TABS) {
            return { primaryTabs: allTabs, overflowTabs: [] as NavTabItem[] };
        }

        const primary = allTabs.slice(0, MAX_VISIBLE_TABS);
        const overflow = allTabs.slice(MAX_VISIBLE_TABS);

        // Keep the currently active tab visible in the primary 4 tabs if it lives in overflow.
        const activeInOverflowIdx = overflow.findIndex((t) => t.active);
        if (activeInOverflowIdx >= 0) {
            const activeTab = overflow[activeInOverflowIdx];
            const replaced = primary[MAX_VISIBLE_TABS - 1];
            primary[MAX_VISIBLE_TABS - 1] = activeTab;
            overflow[activeInOverflowIdx] = replaced;
        }

        return { primaryTabs: primary, overflowTabs: overflow };
    }, [url, visibleSections]);

    useEffect(() => {
        setOverflowOpen(false);
    }, [url]);

    useEffect(() => {
        if (!overflowOpen) return;
        const onPointerDown = (e: MouseEvent) => {
            if (overflowRef.current && !overflowRef.current.contains(e.target as Node)) {
                setOverflowOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setOverflowOpen(false);
        };
        document.addEventListener('mousedown', onPointerDown);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onPointerDown);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, [overflowOpen]);

    return (
        <div className="space-y-6">
            <div className="border-b border-zinc-200/80 pb-5 dark:border-zinc-800/80">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
                    <Link
                        href="/admin"
                        className="font-medium text-emerald-700 hover:text-emerald-600 dark:text-emerald-400 dark:hover:text-emerald-300"
                    >
                        Admin Settings
                    </Link>
                    {sectionTitle && (
                        <>
                            <span className="text-zinc-400 dark:text-zinc-600">/</span>
                            <span className="text-zinc-800 dark:text-zinc-200">{sectionTitle}</span>
                        </>
                    )}
                </div>

                <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl dark:text-white">
                    {title}
                </h1>
                <p className="mt-1 text-sm text-zinc-600 dark:text-zinc-400">{subtitle}</p>

                <nav aria-label="Admin settings sections" className="mt-5 flex flex-wrap items-center gap-2">
                    {primaryTabs.map((tab) => (
                        <Link
                            key={tab.id}
                            href={tab.href}
                            className={`flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition ${
                                tab.active
                                    ? 'bg-emerald-500 font-semibold text-zinc-950'
                                    : 'border border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white'
                            }`}
                        >
                            {tab.icon && <span>{tab.icon}</span>}
                            <span>{tab.label}</span>
                        </Link>
                    ))}

                    {overflowTabs.length > 0 && (
                        <div ref={overflowRef} className="relative">
                            <button
                                type="button"
                                aria-expanded={overflowOpen}
                                aria-haspopup="menu"
                                onClick={() => setOverflowOpen((v) => !v)}
                                className={`inline-flex items-center gap-1 rounded-xl border px-3 py-1.5 font-mono text-xs font-semibold transition ${
                                    overflowOpen
                                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/70 dark:text-zinc-300 dark:hover:bg-zinc-800'
                                }`}
                            >
                                <span>+{overflowTabs.length}</span>
                                <svg
                                    className={`h-3 w-3 transition-transform ${overflowOpen ? 'rotate-180' : ''}`}
                                    viewBox="0 0 20 20"
                                    fill="currentColor"
                                >
                                    <path
                                        fillRule="evenodd"
                                        d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z"
                                        clipRule="evenodd"
                                    />
                                </svg>
                            </button>

                            {overflowOpen && (
                                <div
                                    role="menu"
                                    className="absolute left-0 z-30 mt-1.5 w-52 rounded-xl border border-zinc-200 bg-white p-1.5 shadow-xl dark:border-zinc-800 dark:bg-zinc-950"
                                >
                                    {overflowTabs.map((tab) => (
                                        <Link
                                            key={tab.id}
                                            role="menuitem"
                                            href={tab.href}
                                            onClick={() => setOverflowOpen(false)}
                                            className="flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 hover:text-zinc-950 dark:text-zinc-300 dark:hover:bg-zinc-900 dark:hover:text-white"
                                        >
                                            {tab.icon && <span>{tab.icon}</span>}
                                            <span>{tab.label}</span>
                                        </Link>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </nav>
            </div>

            {children}
        </div>
    );
}
