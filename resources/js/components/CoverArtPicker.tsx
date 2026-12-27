import { useEffect, useRef, useState } from 'react';

const MAX_COVER_BYTES = 10 * 1024 * 1024;

interface CoverArtPickerProps {
    id: string;
    label?: string;
    file: File | null;
    existingUrl?: string | null;
    error?: string;
    onChange: (file: File | null, validationError?: string) => void;
    compact?: boolean;
}

export function CoverArtPicker({
    id,
    label = 'Cover Art (optional)',
    file,
    existingUrl = null,
    error,
    onChange,
    compact = false,
}: CoverArtPickerProps) {
    const inputRef = useRef<HTMLInputElement | null>(null);
    const [previewUrl, setPreviewUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!file) {
            setPreviewUrl(null);
            return;
        }
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [file]);

    const handleFileSelect = (picked: File | null) => {
        if (!picked) {
            onChange(null);
            return;
        }
        if (picked.size > MAX_COVER_BYTES) {
            onChange(null, 'Cover art must not exceed 10 MB.');
            return;
        }
        if (!/\.(png|jpe?g|gif)$/i.test(picked.name) && !picked.type.startsWith('image/')) {
            onChange(null, 'Cover art must be PNG, JPG, or GIF.');
            return;
        }
        onChange(picked);
    };

    const shownPreview = previewUrl ?? existingUrl;

    return (
        <div>
            {label && (
                <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                    {label}
                </label>
            )}
            <div className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-2.5 dark:border-zinc-800 dark:bg-zinc-900/70">
                <div
                    className={`${compact ? 'h-10 w-10' : 'h-12 w-12'} shrink-0 overflow-hidden rounded-lg border border-zinc-200 bg-zinc-200 dark:border-zinc-800 dark:bg-zinc-800`}
                >
                    {shownPreview ? (
                        <img src={shownPreview} alt="Playlist cover preview" className="h-full w-full object-cover" />
                    ) : (
                        <div className="flex h-full w-full items-center justify-center text-sm text-zinc-500">♫</div>
                    )}
                </div>

                <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-200">
                        {file ? file.name : existingUrl ? 'Custom or current cover' : 'PNG, JPG, or GIF up to 10 MB'}
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                        <label
                            htmlFor={id}
                            className="cursor-pointer rounded-lg border border-zinc-300 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                        >
                            {file || existingUrl ? 'Change Cover' : 'Upload Cover'}
                        </label>
                        {file && (
                            <button
                                type="button"
                                onClick={() => {
                                    if (inputRef.current) inputRef.current.value = '';
                                    onChange(null);
                                }}
                                className="rounded-lg px-2 py-1 text-[11px] text-rose-600 hover:bg-rose-500/10 dark:text-rose-400"
                            >
                                Remove
                            </button>
                        )}
                    </div>
                </div>

                <input
                    ref={inputRef}
                    id={id}
                    type="file"
                    accept="image/png,image/jpeg,image/gif"
                    onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
                    className="sr-only"
                />
            </div>
            {error && <p className="mt-1 text-xs text-rose-500 dark:text-rose-400">{error}</p>}
        </div>
    );
}
