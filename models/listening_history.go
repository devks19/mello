package models

import (
	"time"

	"go.laravel.com/model"
)

type ListeningHistory struct {
	model.Model

	ID                       int64      `json:"id"`
	UserID                   int64      `json:"user_id"`
	TrackID                  int64      `json:"track_id"`
	PlaybackSessionID        string     `json:"playback_session_id"`
	StartedAt                time.Time  `json:"started_at"`
	ListeningDurationSeconds float64    `json:"listening_duration_seconds"`
	TrackDurationSeconds     float64    `json:"track_duration_seconds"`
	CompletionPercentage     float64    `json:"completion_percentage"`
	IsSkipped                bool       `json:"is_skipped"`
	EventType                string     `json:"event_type"`
	InteractionScore         float64    `json:"interaction_score"`
	EventAt                  time.Time  `json:"event_at"`
	CreatedAt                *time.Time `json:"created_at"`

	Track *Track `json:"track,omitzero" model:"belongs_to"`
	User  *User  `json:"user,omitzero" model:"belongs_to"`
}

type UserTrackInteraction struct {
	model.Model

	ID               int64      `json:"id"`
	UserID           int64      `json:"user_id"`
	TrackID          int64      `json:"track_id"`
	IsLiked          bool       `json:"is_liked" db:",default"`
	LikedAt          *time.Time `json:"liked_at"`
	IsSaved          bool       `json:"is_saved" db:",default"`
	SavedAt          *time.Time `json:"saved_at"`
	PlaylistAddCount int        `json:"playlist_add_count" db:",default"`
	PlayCount        int        `json:"play_count" db:",default"`
	SkipCount        int        `json:"skip_count" db:",default"`
	LastPlayedAt     *time.Time `json:"last_played_at"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`

	Track *Track `json:"track,omitzero" model:"belongs_to"`
}
