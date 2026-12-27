package models

import (
	"time"

	"go.laravel.com/model"
)

type RecommendationBatch struct {
	model.Model

	ID          int64     `json:"id"`
	UserID      int64     `json:"user_id"`
	Status      string    `json:"status"`
	GeneratedAt time.Time `json:"generated_at"`
	ExpiresAt   time.Time `json:"expires_at"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`

	Items []RecommendationBatchItem `json:"items,omitzero" model:"has_many,foreign_key=batch_id"`
}

type RecommendationBatchItem struct {
	model.Model

	ID                  int64      `json:"id"`
	BatchID             int64      `json:"batch_id"`
	TrackID             int64      `json:"track_id"`
	Position            int        `json:"position"`
	RecommendationScore float64    `json:"recommendation_score"`
	Source              string     `json:"source"`
	ServedAt            *time.Time `json:"served_at"`
	CreatedAt           *time.Time `json:"created_at"`

	Track *Track `json:"track,omitzero" model:"belongs_to"`
}
