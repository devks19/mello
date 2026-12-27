package models

import (
	"time"
	"uuid"

	"go.laravel.com/model"
)

type Playlist struct {
	model.Model

	ID          int64     `json:"id"`
	UUID        uuid.UUID `json:"uuid"`
	UserID      *int64    `json:"user_id"`
	IsPublic    bool      `json:"is_public"`
	Name        string    `json:"name"`
	Description *string   `json:"description"`
	ArtHash     string    `json:"art_hash" db:",default"`
	ArtPath     *string   `json:"art_path"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`

	User        *User           `json:"user,omitzero" model:"belongs_to"`
	Tracks      []PlaylistTrack `json:"tracks,omitzero" model:"belongs_to_many"`
	TracksCount *int            `json:"tracks_count,omitzero" model:"count"`
}

func (Playlist) RouteKeyName() string { return "uuid" }

type PlaylistTrackJoin struct {
	Position  int       `json:"position"`
	CreatedAt time.Time `json:"created_at"`
}

type PlaylistTrack struct {
	Track
	Join PlaylistTrackJoin `json:"join" model:"join"`
}
