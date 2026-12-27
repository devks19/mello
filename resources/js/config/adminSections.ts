export interface AdminSection {
    id: string;
    title: string;
    shortTitle: string;
    description: string;
    href: string;
    category: 'Media & Catalog' | 'Performance & Caching' | 'Access Control';
    icon: string;
    permissions: string[];
}

export const ADMIN_SECTIONS: AdminSection[] = [
    {
        id: 'uploads',
        title: 'Track Uploads & Buffer Periods',
        shortTitle: 'Track Uploads',
        description:
            'Upload audio tracks and cover art, edit metadata, and configure how many seconds each streamed chunk buffers per song.',
        href: '/admin/uploads',
        category: 'Media & Catalog',
        icon: '⬆',
        permissions: ['tracks.upload', 'tracks.update', 'tracks.delete'],
    },
    {
        id: 'genres',
        title: 'Customizing Genres',
        shortTitle: 'Genres',
        description:
            'Add, rename, or remove catalog genres that dynamically populate the genre dropdown when uploading or editing tracks.',
        href: '/admin/genres',
        category: 'Media & Catalog',
        icon: '🏷',
        permissions: ['genres.manage', 'tracks.upload'],
    },
    {
        id: 'public-playlists',
        title: 'Public Playlists',
        shortTitle: 'Public Playlists',
        description:
            'Create and curate official catalog playlists managed solely by admins and featured on every user’s Home Feed.',
        href: '/admin/playlists',
        category: 'Media & Catalog',
        icon: '📻',
        permissions: ['public_playlists.manage'],
    },
    {
        id: 'artwork',
        title: 'Album Art Cache & Variants',
        shortTitle: 'Artwork Cache',
        description:
            'Pre-warm 96x96 thumbnails and 400x400 cover variants across concurrent Go workers and inspect artwork sources.',
        href: '/admin/artwork',
        category: 'Performance & Caching',
        icon: '🖼',
        permissions: ['artwork.manage'],
    },
    {
        id: 'recommendation-performance',
        title: 'Recommendation Performance',
        shortTitle: 'Recommendation Stats',
        description:
            'Review top 5 statistics for songs performed, genres performed, top listener tastes, and top songs.',
        href: '/admin/recommendations',
        category: 'Performance & Caching',
        icon: '📊',
        permissions: ['admin.access'],
    },
    {
        id: 'roles',
        title: 'Roles & Permissions (RBAC)',
        shortTitle: 'Roles & RBAC',
        description: 'Customize per-module permission matrices for roles and create or remove custom access profiles.',
        href: '/admin/roles',
        category: 'Access Control',
        icon: '🛡',
        permissions: ['roles.view', 'roles.manage'],
    },
    {
        id: 'users',
        title: 'Users & Role Assignments',
        shortTitle: 'Users',
        description:
            'Browse registered user accounts, filter by assigned role, and assign users to built-in or custom roles.',
        href: '/admin/users',
        category: 'Access Control',
        icon: '👥',
        permissions: ['roles.view', 'roles.manage'],
    },
];
