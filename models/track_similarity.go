package models

import (
	"time"

	"go.laravel.com/model"
)

type TrackSimilarity struct {
	model.Model

	ID              int64     `json:"id"`
	TrackID         int64     `json:"track_id"`
	SimilarTrackID  int64     `json:"similar_track_id"`
	GenreScore      float64   `json:"genre_score"`
	TagScore        float64   `json:"tag_score"`
	ArtistScore     float64   `json:"artist_score"`
	LanguageScore   float64   `json:"language_score"`
	MoodScore       float64   `json:"mood_score"`
	BPMScore        float64   `json:"bpm_score"`
	SimilarityScore float64   `json:"similarity_score"`
	CreatedAt       time.Time `json:"created_at"`
	UpdatedAt       time.Time `json:"updated_at"`

	SimilarTrack *Track `json:"similar_track,omitzero" model:"belongs_to,foreign_key=similar_track_id"`
}
