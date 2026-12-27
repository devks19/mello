import { Head, Link } from '@inertiajs/react';

interface Props {
    error: {
        status: number;
        message: string;
    };
}

export default function Error({ error }: Props) {
    return (
        <>
            <Head title={`${error.status} — mello`} />
            <div className="flex min-h-screen flex-col items-center justify-center bg-zinc-50 px-6 text-zinc-900 dark:bg-[#09090d] dark:text-zinc-100">
                <div className="w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-8 text-center shadow-sm dark:border-zinc-800 dark:bg-zinc-950">
                    <div className="text-3xl font-black text-rose-500">{error.status}</div>
                    <p className="mt-2 text-sm text-zinc-600 dark:text-zinc-400">
                        {error.message || 'You do not have permission to access this resource.'}
                    </p>
                    <div className="mt-6 flex items-center justify-center gap-3">
                        <Link
                            href="/"
                            className="rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-zinc-950 hover:bg-emerald-400"
                        >
                            Back to Library
                        </Link>
                        {error.status === 403 && (
                            <Link
                                href="/login"
                                className="rounded-xl border border-zinc-200 bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-700 hover:bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-200"
                            >
                                Switch Account
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        </>
    );
}
