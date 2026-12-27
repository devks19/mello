package models

import (
	"time"

	"go.laravel.com/model"
)

type RecommendationAnalyticsEvent struct {
	model.Model

	ID                       int64      `json:"id"`
	UserID                   *int64     `json:"user_id"`
	TrackID                  int64      `json:"track_id"`
	BatchItemID              *int64     `json:"batch_item_id"`
	EventType                string     `json:"event_type"`
	CompletionPercentage     float64    `json:"completion_percentage"`
	ListeningDurationSeconds float64    `json:"listening_duration_seconds"`
	Source                   string     `json:"source"`
	CreatedAt                *time.Time `json:"created_at"`
}
