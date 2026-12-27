import { useEffect } from 'react';

interface ConfirmDialogProps {
    open: boolean;
    title: string;
    description: string;
    confirmLabel?: string;
    cancelLabel?: string;
    loading?: boolean;
    tone?: 'danger' | 'warning';
    onConfirm: () => void;
    onCancel: () => void;
}

export function ConfirmDialog({
    open,
    title,
    description,
    confirmLabel = 'Delete',
    cancelLabel = 'Cancel',
    loading = false,
    tone = 'danger',
    onConfirm,
    onCancel,
}: ConfirmDialogProps) {
    useEffect(() => {
        if (!open) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !loading) {
                onCancel();
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [loading, onCancel, open]);

    if (!open) return null;

    const iconClasses =
        tone === 'danger'
            ? 'border-rose-500/30 bg-rose-500/15 text-rose-600 dark:text-rose-400'
            : 'border-amber-500/30 bg-amber-500/15 text-amber-600 dark:text-amber-400';

    const confirmClasses =
        tone === 'danger'
            ? 'bg-rose-500 text-white hover:bg-rose-400 focus-visible:ring-rose-400'
            : 'bg-amber-500 text-zinc-950 hover:bg-amber-400 focus-visible:ring-amber-400';

    return (
        <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="confirm-dialog-title"
            aria-describedby="confirm-dialog-desc"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
            <button
                type="button"
                aria-label="Close confirmation dialog"
                disabled={loading}
                onClick={onCancel}
                className="fixed inset-0 bg-black/50 backdrop-blur-sm dark:bg-black/75"
            />

            <div className="relative z-10 w-full max-w-md rounded-2xl border border-zinc-200 bg-white p-6 shadow-2xl dark:border-zinc-800 dark:bg-zinc-950 dark:ring-1 dark:ring-white/5">
                <div className="flex items-start gap-4">
                    <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${iconClasses}`}
                    >
                        <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                            <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"
                            />
                        </svg>
                    </div>

                    <div className="min-w-0 flex-1">
                        <h3 id="confirm-dialog-title" className="text-base font-semibold text-zinc-900 dark:text-white">
                            {title}
                        </h3>
                        <p
                            id="confirm-dialog-desc"
                            className="mt-1.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-400"
                        >
                            {description}
                        </p>
                    </div>
                </div>

                <div className="mt-6 flex items-center justify-end gap-2.5">
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onCancel}
                        className="rounded-xl border border-zinc-200 bg-zinc-100 px-4 py-2 text-xs font-medium text-zinc-700 transition hover:bg-zinc-200 hover:text-zinc-900 disabled:opacity-50 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800 dark:hover:text-white"
                    >
                        {cancelLabel}
                    </button>
                    <button
                        type="button"
                        disabled={loading}
                        onClick={onConfirm}
                        className={`rounded-xl px-4 py-2 text-xs font-semibold shadow-sm transition focus-visible:ring-2 focus-visible:outline-none disabled:opacity-50 ${confirmClasses}`}
                    >
                        {loading ? 'Deleting...' : confirmLabel}
                    </button>
                </div>
            </div>
        </div>
    );
}
