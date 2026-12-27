package models

import (
	"time"

	"go.laravel.com/model"
)

type TrackCooccurrence struct {
	model.Model

	ID                int64     `json:"id"`
	TrackID           int64     `json:"track_id"`
	RelatedTrackID    int64     `json:"related_track_id"`
	SharedUsersCount  int       `json:"shared_users_count"`
	TrackUsersCount   int       `json:"track_users_count"`
	RelatedUsersCount int       `json:"related_users_count"`
	CosineScore       float64   `json:"cosine_score"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`

	RelatedTrack *Track `json:"related_track,omitzero" model:"belongs_to,foreign_key=related_track_id"`
}
