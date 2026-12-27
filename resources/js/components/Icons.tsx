interface IconProps {
    className?: string;
}

export function PlayIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polygon points="7 4.5 19.5 12 7 19.5 7 4.5" />
        </svg>
    );
}

export function PauseIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <rect x="6.5" y="4.5" width="3.5" height="15" rx="1.2" />
            <rect x="14" y="4.5" width="3.5" height="15" rx="1.2" />
        </svg>
    );
}

export function SkipPrevIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <line x1="5.5" y1="5.5" x2="5.5" y2="18.5" />
            <polygon points="18.5 5.5 9.5 12 18.5 18.5 18.5 5.5" />
        </svg>
    );
}

export function SkipNextIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.9}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polygon points="5.5 5.5 14.5 12 5.5 18.5 5.5 5.5" />
            <line x1="18.5" y1="5.5" x2="18.5" y2="18.5" />
        </svg>
    );
}

export function VolumeIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polygon points="11 5 6 9 3 9 3 15 6 15 11 19 11 5" />
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            <path d="M18.5 5.5a9 9 0 0 1 0 13" />
        </svg>
    );
}

export function VolumeMutedIcon({ className = 'h-4 w-4' }: IconProps) {
    return (
        <svg
            className={className}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.85}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
        >
            <polygon points="11 5 6 9 3 9 3 15 6 15 11 19 11 5" />
            <path d="m16 9 5 6" />
            <path d="m21 9-5 6" />
        </svg>
    );
}
