package models

import (
	"time"

	"go.laravel.com/model"
)

type UserGenrePreference struct {
	model.Model

	ID               int64      `json:"id"`
	UserID           int64      `json:"user_id"`
	Genre            string     `json:"genre"`
	RawScore         float64    `json:"raw_score"`
	DecayedScore     float64    `json:"decayed_score"`
	NormalizedScore  float64    `json:"normalized_score"`
	InteractionCount int        `json:"interaction_count"`
	LastInteractedAt *time.Time `json:"last_interacted_at"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
}

type UserArtistPreference struct {
	model.Model

	ID               int64      `json:"id"`
	UserID           int64      `json:"user_id"`
	Artist           string     `json:"artist"`
	RawScore         float64    `json:"raw_score"`
	DecayedScore     float64    `json:"decayed_score"`
	NormalizedScore  float64    `json:"normalized_score"`
	InteractionCount int        `json:"interaction_count"`
	LastInteractedAt *time.Time `json:"last_interacted_at"`
	CreatedAt        time.Time  `json:"created_at"`
	UpdatedAt        time.Time  `json:"updated_at"`
}
