import { readXSRFToken } from '../hooks/useAuth';
import type {
    HomeFeedPage,
    RecommendationAnalyticsSummary,
    SimilarTracksPage,
    TasteProfile,
} from '../types/recommendations';

interface APIEnvelope<T> {
    isError: boolean;
    message: string;
    data: T;
}

async function apiRequest<T>(url: string, init?: RequestInit): Promise<T> {
    const method = (init?.method ?? 'GET').toUpperCase();
    const headers: Record<string, string> = {
        Accept: 'application/json',
        ...(init?.headers as Record<string, string> | undefined),
    };
    if (method !== 'GET' && method !== 'HEAD') {
        if (!headers['Content-Type'] && init?.body) {
            headers['Content-Type'] = 'application/json';
        }
        const xsrf = readXSRFToken();
        if (xsrf) {
            headers['X-XSRF-TOKEN'] = xsrf;
        }
    }

    const res = await fetch(url, {
        ...init,
        method,
        headers,
        credentials: 'same-origin',
    });

    const json = (await res.json().catch(() => null)) as APIEnvelope<T> | null;
    if (!res.ok || !json || json.isError) {
        throw new Error(json?.message ?? `Request failed (${res.status})`);
    }
    return json.data;
}

export function fetchHomeFeed(cursor = '', limit = 12): Promise<HomeFeedPage> {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    if (cursor) {
        params.set('cursor', cursor);
    }
    return apiRequest<HomeFeedPage>(`/api/home/feed?${params.toString()}`);
}

export function fetchSimilarTracks(trackUuid: string, cursor = '', limit = 10): Promise<SimilarTracksPage> {
    const params = new URLSearchParams();
    params.set('limit', String(limit));
    if (cursor) {
        params.set('cursor', cursor);
    }
    return apiRequest<SimilarTracksPage>(`/api/tracks/${encodeURIComponent(trackUuid)}/similar?${params.toString()}`);
}

export async function fetchUserTaste(): Promise<TasteProfile> {
    const data = await apiRequest<{ taste: TasteProfile }>('/api/users/me/taste');
    return data.taste;
}

export async function saveOnboardingGenres(genres: string[]): Promise<string[]> {
    const data = await apiRequest<{ onboarding_genres: string[] }>('/api/users/me/onboarding-genres', {
        method: 'PUT',
        body: JSON.stringify({ genres }),
    });
    return data.onboarding_genres ?? [];
}

export interface ListeningEventPayload {
    track_uuid: string;
    playback_session_id: string;
    started_at: string;
    listening_duration_seconds: number;
    track_duration_seconds: number;
    skipped: boolean;
    event_type: 'play' | 'complete' | 'skip' | 'repeat';
}

export function postListeningEvent(payload: ListeningEventPayload): Promise<unknown> {
    return apiRequest('/api/listening-events', {
        method: 'POST',
        body: JSON.stringify(payload),
    });
}

export function toggleTrackLikeRequest(
    trackUuid: string,
    liked: boolean,
): Promise<{ track_uuid: string; is_liked: boolean; changed: boolean }> {
    return apiRequest(`/api/tracks/${encodeURIComponent(trackUuid)}/like`, {
        method: liked ? 'POST' : 'DELETE',
    });
}

export function toggleTrackSaveRequest(
    trackUuid: string,
    saved: boolean,
): Promise<{ track_uuid: string; is_saved: boolean; changed: boolean }> {
    return apiRequest(`/api/tracks/${encodeURIComponent(trackUuid)}/save`, {
        method: saved ? 'POST' : 'DELETE',
    });
}

export function postRecommendationClick(trackUuid: string, source = 'home_feed'): Promise<unknown> {
    return apiRequest(`/api/recommendations/tracks/${encodeURIComponent(trackUuid)}/click`, {
        method: 'POST',
        body: JSON.stringify({ source }),
    });
}

export async function fetchRecommendationAnalytics(): Promise<RecommendationAnalyticsSummary> {
    const data = await apiRequest<{ metrics: RecommendationAnalyticsSummary }>('/api/recommendations/analytics');
    return data.metrics;
}
