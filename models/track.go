package models

import (
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/model"
)

type Track struct {
	model.Model

	ID              int64             `json:"id"`
	UUID            uuid.UUID         `json:"uuid"`
	Title           string            `json:"title"`
	Artist          string            `json:"artist"`
	Album           string            `json:"album"`
	Genre           string            `json:"genre"`
	Tags            db.JSON[[]string] `json:"tags" db:",default"`
	Language        string            `json:"language" db:",default"`
	Mood            string            `json:"mood" db:",default"`
	IsPublished     bool              `json:"is_published"`
	ReleasedAt      *time.Time        `json:"released_at"`
	DurationSeconds int               `json:"duration_seconds"`
	BPM             int               `json:"bpm"`
	AccentColor     string            `json:"accent_color"`
	ArtHash         string            `json:"art_hash"`
	ArtPath         *string           `json:"art_path"`
	AudioPath       string            `json:"audio_path"`
	AudioMime       string            `json:"audio_mime" db:",default"`
	FileSize        int64             `json:"file_size"`
	ChunkSize       int               `json:"chunk_size"`
	BufferSeconds   int               `json:"buffer_seconds" db:",default"`
	PlayCount       int64             `json:"play_count" db:",default"`
	Waveform        db.JSON[[]int]    `json:"waveform"`
	CreatedAt       time.Time         `json:"created_at"`
	UpdatedAt       time.Time         `json:"updated_at"`

	Playlists []Playlist `json:"playlists,omitzero" model:"belongs_to_many"`
}

func (Track) RouteKeyName() string { return "uuid" }
