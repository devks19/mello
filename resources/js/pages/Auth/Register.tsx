import { Head, Link, useForm } from '@inertiajs/react';
import type { FormEvent } from 'react';
import { useTheme } from '../../hooks/useTheme';

export default function Register() {
    const { theme, toggleTheme } = useTheme();
    const { data, setData, post, processing, errors } = useForm({
        name: '',
        email: '',
        password: '',
        password_confirmation: '',
    });

    const submit = (e: FormEvent) => {
        e.preventDefault();
        post('/register');
    };

    return (
        <>
            <Head title="Create Account — mello" />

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
                        <h1 className="text-xl font-bold tracking-tight text-zinc-900 dark:text-white">
                            Create account
                        </h1>
                        <p className="mt-1 text-xs text-zinc-500 dark:text-zinc-400">
                            New accounts start with the User listener role. Admins can adjust roles anytime.
                        </p>
                    </div>

                    <form onSubmit={submit} className="space-y-4">
                        <div>
                            <label
                                htmlFor="reg-name"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Name
                            </label>
                            <input
                                id="reg-name"
                                type="text"
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                placeholder="Alex Rivera"
                                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:placeholder-zinc-500"
                            />
                            {errors.name && (
                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{errors.name}</p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="reg-email"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Email address
                            </label>
                            <input
                                id="reg-email"
                                type="email"
                                value={data.email}
                                onChange={(e) => setData('email', e.target.value)}
                                placeholder="alex@example.com"
                                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 placeholder-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white dark:placeholder-zinc-500"
                            />
                            {errors.email && (
                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{errors.email}</p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="reg-password"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Password (min 8 chars)
                            </label>
                            <input
                                id="reg-password"
                                type="password"
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                            />
                            {errors.password && (
                                <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{errors.password}</p>
                            )}
                        </div>

                        <div>
                            <label
                                htmlFor="reg-password-confirm"
                                className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300"
                            >
                                Confirm Password
                            </label>
                            <input
                                id="reg-password-confirm"
                                type="password"
                                value={data.password_confirmation}
                                onChange={(e) => setData('password_confirmation', e.target.value)}
                                className="w-full rounded-xl border border-zinc-300 bg-zinc-50 px-3.5 py-2.5 text-sm text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-800 dark:bg-zinc-900 dark:text-white"
                            />
                        </div>

                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-semibold text-zinc-950 transition hover:bg-emerald-400 disabled:opacity-50"
                        >
                            {processing ? 'Creating account...' : 'Create Account'}
                        </button>
                    </form>

                    <div className="flex items-center justify-between border-t border-zinc-200/80 pt-4 text-xs text-zinc-500 dark:border-zinc-800/80 dark:text-zinc-400">
                        <Link href="/" className="hover:text-zinc-900 dark:hover:text-white">
                            ← Back to Library
                        </Link>
                        <Link
                            href="/login"
                            className="font-medium text-emerald-700 hover:text-emerald-600 dark:text-emerald-400"
                        >
                            Already have an account →
                        </Link>
                    </div>
                </div>
            </div>
        </>
    );
}
