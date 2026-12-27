import { useState } from 'react';
import type { KeyboardEvent } from 'react';

interface TagInputProps {
    id: string;
    value: string;
    onChange: (nextCsv: string) => void;
    error?: string;
}

const SUGGESTED_TAGS = [
    'chill',
    'upbeat',
    'energetic',
    'late night',
    'electronic',
    'acoustic',
    'lofi',
    'synthwave',
    'bollywood',
    'ambient',
];

function parseTagsCsv(csv: string): string[] {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const part of csv.split(',')) {
        const clean = part.trim().replace(/^#/, '').toLowerCase();
        if (!clean || seen.has(clean)) continue;
        seen.add(clean);
        out.push(clean);
    }
    return out;
}

export function TagInput({ id, value, onChange, error }: TagInputProps) {
    const [draft, setDraft] = useState('');
    const tags = parseTagsCsv(value);

    const commitTags = (raw: string) => {
        const additions = parseTagsCsv(raw);
        if (additions.length === 0) return;
        const merged = Array.from(new Set([...tags, ...additions])).slice(0, 20);
        onChange(merged.join(', '));
        setDraft('');
    };

    const removeTag = (tagToRemove: string) => {
        onChange(tags.filter((t) => t !== tagToRemove).join(', '));
    };

    const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' || e.key === ',') {
            e.preventDefault();
            commitTags(draft);
        } else if (e.key === 'Backspace' && draft === '' && tags.length > 0) {
            removeTag(tags[tags.length - 1]);
        }
    };

    return (
        <div className="space-y-2">
            <div
                className={`flex flex-wrap items-center gap-1.5 rounded-xl border bg-zinc-50 px-3 py-2 transition dark:bg-zinc-900/90 ${
                    error
                        ? 'border-rose-500/70 focus-within:border-rose-400'
                        : 'border-zinc-300 focus-within:border-emerald-500 dark:border-zinc-800'
                }`}
            >
                {tags.map((tag) => (
                    <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-xs font-medium text-emerald-700 dark:text-emerald-300"
                    >
                        <span>#{tag}</span>
                        <button
                            type="button"
                            onClick={() => removeTag(tag)}
                            aria-label={`Remove tag ${tag}`}
                            className="text-emerald-700/70 hover:text-rose-500 dark:text-emerald-300/70 dark:hover:text-rose-300"
                        >
                            ×
                        </button>
                    </span>
                ))}
                <input
                    id={id}
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    onKeyDown={onKeyDown}
                    onBlur={() => {
                        if (draft.trim()) commitTags(draft);
                    }}
                    placeholder={tags.length === 0 ? 'Add tags (e.g. chill, synthwave) & press Enter...' : 'Add tag...'}
                    className="min-w-[160px] flex-1 bg-transparent py-0.5 text-sm text-zinc-900 placeholder-zinc-400 focus:outline-none dark:text-white dark:placeholder-zinc-500"
                />
            </div>

            <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[10px] font-medium text-zinc-500 uppercase">Quick add:</span>
                {SUGGESTED_TAGS.filter((t) => !tags.includes(t))
                    .slice(0, 7)
                    .map((suggested) => (
                        <button
                            key={suggested}
                            type="button"
                            onClick={() => commitTags(suggested)}
                            className="rounded-full border border-zinc-200 bg-white px-2 py-0.5 text-[10px] text-zinc-600 transition hover:border-emerald-500/40 hover:text-emerald-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-emerald-300"
                        >
                            + {suggested}
                        </button>
                    ))}
            </div>

            {error && <p className="text-xs text-rose-500 dark:text-rose-400">{error}</p>}
        </div>
    );
}
