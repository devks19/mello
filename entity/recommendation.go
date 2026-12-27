package entity

import (
	"time"

	"app/models"
)

type ListeningEventInput struct {
	TrackUUID                string
	PlaybackSessionID        string
	StartedAt                time.Time
	ListeningDurationSeconds float64
	TrackDurationSeconds     float64
	Skipped                  *bool
	EventType                string
}

type GenrePreferenceSummary struct {
	Genre            string  `json:"genre"`
	DecayedScore     float64 `json:"decayed_score"`
	NormalizedScore  float64 `json:"normalized_score"`
	InteractionCount int     `json:"interaction_count"`
}

type ArtistPreferenceSummary struct {
	Artist           string  `json:"artist"`
	DecayedScore     float64 `json:"decayed_score"`
	NormalizedScore  float64 `json:"normalized_score"`
	InteractionCount int     `json:"interaction_count"`
}

type TasteProfile struct {
	UserID           int64                     `json:"user_id"`
	OnboardingGenres []string                  `json:"onboarding_genres"`
	TopGenres        []GenrePreferenceSummary  `json:"top_genres"`
	TopArtists       []ArtistPreferenceSummary `json:"top_artists"`
	TopTracks        []models.Track            `json:"top_tracks"`
	LikedTracksCount int                       `json:"liked_tracks_count"`
	SavedTracksCount int                       `json:"saved_tracks_count"`
	LikedTrackUUIDs  []string                  `json:"liked_track_uuids"`
	SavedTrackUUIDs  []string                  `json:"saved_track_uuids"`
	TotalPlays       int                       `json:"total_plays"`
	IsColdStart      bool                      `json:"is_cold_start"`
}

type SimilarTrackItem struct {
	Track           models.Track `json:"track"`
	SimilarityScore float64      `json:"similarity_score"`
	GenreScore      float64      `json:"genre_score"`
	TagScore        float64      `json:"tag_score"`
	ArtistScore     float64      `json:"artist_score"`
	LanguageScore   float64      `json:"language_score"`
	MoodScore       float64      `json:"mood_score"`
	BPMScore        float64      `json:"bpm_score"`
}

type SimilarTracksPage struct {
	Tracks     []SimilarTrackItem `json:"tracks"`
	NextCursor string             `json:"nextCursor"`
	HasMore    bool               `json:"hasMore"`
}

type RecommendedTrackItem struct {
	Track               models.Track `json:"track"`
	RecommendationScore float64      `json:"recommendation_score"`
	Source              string       `json:"source"`
	Position            int          `json:"position"`
}

type HomeFeedPage struct {
	Tracks     []RecommendedTrackItem `json:"tracks"`
	NextCursor string                 `json:"nextCursor"`
	HasMore    bool                   `json:"hasMore"`
	BatchID    int64                  `json:"batchId,omitempty"`
}

type RecommendationAnalyticsSummary struct {
	Impressions              int64   `json:"impressions"`
	Clicks                   int64   `json:"clicks"`
	PlayStarts               int64   `json:"play_starts"`
	Completions              int64   `json:"completions"`
	Skips                    int64   `json:"skips"`
	Likes                    int64   `json:"likes"`
	Saves                    int64   `json:"saves"`
	PlaylistAdds             int64   `json:"playlist_adds"`
	Repeats                  int64   `json:"repeats"`
	ClickThroughRate         float64 `json:"click_through_rate"`
	RecommendationToPlayRate float64 `json:"recommendation_to_play_rate"`
	AverageListeningDuration float64 `json:"average_listening_duration"`
	CompletionRate           float64 `json:"completion_rate"`
	SkipRate                 float64 `json:"skip_rate"`
	RepeatListeningRate      float64 `json:"repeat_listening_rate"`
}

type SongPerformanceStat struct {
	TrackUUID        string  `json:"track_uuid"`
	Title            string  `json:"title"`
	Artist           string  `json:"artist"`
	Genre            string  `json:"genre"`
	Plays            int64   `json:"plays"`
	Completions      int64   `json:"completions"`
	Skips            int64   `json:"skips"`
	Likes            int64   `json:"likes"`
	AvgCompletionPct float64 `json:"avg_completion_pct"`
	PerformanceScore float64 `json:"performance_score"`
}

type GenrePerformanceStat struct {
	Genre       string  `json:"genre"`
	TrackCount  int64   `json:"track_count"`
	Plays       int64   `json:"plays"`
	Completions int64   `json:"completions"`
	Skips       int64   `json:"skips"`
	Likes       int64   `json:"likes"`
	TotalScore  float64 `json:"total_score"`
}

type TopTasteStat struct {
	Category       string  `json:"category"`
	Name           string  `json:"name"`
	ListenersCount int64   `json:"listeners_count"`
	AvgScore       float64 `json:"avg_score"`
	TotalScore     float64 `json:"total_score"`
}

type TopSongStat struct {
	TrackUUID        string `json:"track_uuid"`
	Title            string `json:"title"`
	Artist           string `json:"artist"`
	Genre            string `json:"genre"`
	PlayCount        int64  `json:"play_count"`
	Likes            int64  `json:"likes"`
	Saves            int64  `json:"saves"`
	InteractionPlays int64  `json:"interaction_plays"`
}

type RecommendationPerformanceReport struct {
	SongsPerformed  []SongPerformanceStat  `json:"songs_performed"`
	GenresPerformed []GenrePerformanceStat `json:"genres_performed"`
	TopTastes       []TopTasteStat         `json:"top_tastes"`
	TopSongs        []TopSongStat          `json:"top_songs"`
}
