import { Head, Link, router, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import { useTheme } from '../../hooks/useTheme';

const DEMO_ACCOUNTS = [
    {
        label: 'Administrator',
        badge: 'All Modules + Stream Lab + RBAC',
        email: 'admin@pulsewave.test',
        password: 'password',
        accent: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
    },
    {
        label: 'Moderator',
        badge: 'Playlists & Catalog Only (No Admin/Stream Lab)',
        email: 'moderator@pulsewave.test',
        password: 'password',
        accent: 'border-cyan-500/30 bg-cyan-500/10 text-cyan-700 dark:text-cyan-300',
    },
    {
        label: 'Normal User',
        badge: 'Listener + Create Playlists (No Admin/Stream Lab)',
        email: 'user@pulsewave.test',
        password: 'password',
        accent: 'border-zinc-300 bg-zinc-100 text-zinc-700 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300',
    },
];

export default function Login() {
    const { theme, toggleTheme } = useTheme();
    const { data, setData, post, processing, errors } = useForm({
        email: '',
        password: '',
        remember: false,
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        post('/login');
    };

    const signInAsDemo = (email: string, password: string) => {
        router.post('/login', { email, password, remember: true });
    };

    return (
        <>
            <Head title="Sign In — mello" />

            <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-4 py-12 text-zinc-900 transition-colors dark:bg-[#09090d] dark:text-zinc-100">
                <div className="mb-6 flex w-full max-w-md items-center justify-between">
                    <Link href="/" className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 text-sm font-black text-zinc-950 shadow-md shadow-emerald-500/20">
                            m
                        </div>
                        <span className="text-sm font-bold tracking-tight text-zinc-900 dark:text-white">mello</span>
                    </Link>

                    <button
                        type="button"
                        onClick={toggleTheme}
                        className="rounded-xl border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
                    >
                        {theme === 'dark' ? 'Light Mode' : 'Dark Mode'}
                    </button>
                </div>

                <div className="w-full max-w-md space-y-6 rounded-2xl border border-zinc-200/90 bg-white p-6 shadow-sm sm:p-8 dark:border-zinc-800/90 dark:bg-zinc-950/90">
                    <div>
                        <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">Sign in</h1>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                            Access mello modules and tools based on your assigned role permissions.
                        </p>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        <div>
                            <label
                                htmlFor="login-email"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Email address
                            </label>
                            <input
                                id="login-email"
                                type="email"
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                placeholder="admin@pulsewave.test"
                                autoComplete="email"
                                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:placeholder-zinc-500"
                            />
                            {errors.email && (
                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{errors.email}</p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="login-password"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Password
                            </label>
                            <input
                                id="login-password"
                                type="password"
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                placeholder="••••••••"
                                autoComplete="current-password"
                                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:placeholder-zinc-500"
                            />
                            {errors.password && (
                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{errors.password}</p>
                            )}
                        </div>

                        <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                            <input
                                type="checkbox"
                                checked={data.remember}
                                onChange={(e) => setData('remember', e.target.checked)}
                                className="h-4 w-4 rounded border-zinc-300 accent-emerald-500"
                            />
                            Keep me signed in
                        </label>

                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                        >
                            {processing ? 'Signing in...' : 'Sign In'}
                        </button>
                    </form>

                    <div className="border-t border-zinc-200/80 pt-5 dark:border-zinc-800/80">
                        <div className="mb-2.5 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase dark:text-zinc-400">
                            Quick Role Switch (Demo Accounts · pw: password)
                        </div>
                        <div className="space-y-2">
                            {DEMO_ACCOUNTS.map((acc) => (
                                <button
                                    key={acc.email}
                                    type="button"
                                    onClick={() => signInAsDemo(acc.email, acc.password)}
                                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-zinc-50 px-3 py-2 text-left transition hover:border-emerald-500/40 hover:bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-900/60 dark:hover:bg-zinc-900"
                                >
                                    <div className="min-w-0">
                                        <div className="text-xs font-semibold text-zinc-900 dark:text-white">
                                            {acc.label}
                                        </div>
                                        <div className="truncate font-mono text-[10px] text-zinc-500">{acc.email}</div>
                                    </div>
                                    <span
                                        className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${acc.accent}`}
                                    >
                                        {acc.badge}
                                    </span>
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-zinc-200/80 pt-4 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                        <Link href="/" className="hover:text-zinc-900 dark:hover:text-white">
                            ← Back to Library
                        </Link>
                        <Link
                            href="/register"
                            className="font-medium text-emerald-700 hover:text-emerald-600 dark:text-emerald-400"
                        >
                            Create account →
                        </Link>
                    </div>
                </div>
            </div>
        </>
    );
}
