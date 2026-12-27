package repository

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type TasteRepository struct{}

func NewTasteRepository() *TasteRepository {
	return &TasteRepository{}
}

func (r *TasteRepository) ListGenrePreferences(ctx context.Context, userID int64) ([]models.UserGenrePreference, error) {
	return model.Query[models.UserGenrePreference]().
		WhereEq("user_id", userID).
		OrderByDesc("normalized_score").
		OrderBy("genre").
		Get(ctx)
}

func (r *TasteRepository) ListArtistPreferences(ctx context.Context, userID int64) ([]models.UserArtistPreference, error) {
	return model.Query[models.UserArtistPreference]().
		WhereEq("user_id", userID).
		OrderByDesc("normalized_score").
		OrderBy("artist").
		Get(ctx)
}

func (r *TasteRepository) ReplaceUserPreferences(
	ctx context.Context,
	userID int64,
	genres []models.UserGenrePreference,
	artists []models.UserArtistPreference,
) error {
	now := date.Now(ctx)
	return db.Transaction(ctx, func(tx context.Context) error {
		if _, err := db.Table("user_genre_preferences").WhereEq("user_id", userID).Delete(tx); err != nil {
			return err
		}
		if len(genres) > 0 {
			rows := make([]db.Values, len(genres))
			for i, g := range genres {
				rows[i] = db.Values{
					"user_id":            userID,
					"genre":              g.Genre,
					"raw_score":          g.RawScore,
					"decayed_score":      g.DecayedScore,
					"normalized_score":   g.NormalizedScore,
					"interaction_count":  g.InteractionCount,
					"last_interacted_at": g.LastInteractedAt,
					"created_at":         now,
					"updated_at":         now,
				}
			}
			if _, err := db.Table("user_genre_preferences").Upsert(tx, rows, []string{"user_id", "genre"}, nil); err != nil {
				return err
			}
		}

		if _, err := db.Table("user_artist_preferences").WhereEq("user_id", userID).Delete(tx); err != nil {
			return err
		}
		if len(artists) > 0 {
			rows := make([]db.Values, len(artists))
			for i, a := range artists {
				rows[i] = db.Values{
					"user_id":            userID,
					"artist":             a.Artist,
					"raw_score":          a.RawScore,
					"decayed_score":      a.DecayedScore,
					"normalized_score":   a.NormalizedScore,
					"interaction_count":  a.InteractionCount,
					"last_interacted_at": a.LastInteractedAt,
					"created_at":         now,
					"updated_at":         now,
				}
			}
			if _, err := db.Table("user_artist_preferences").Upsert(tx, rows, []string{"user_id", "artist"}, nil); err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *TasteRepository) UpdateUserOnboardingGenres(ctx context.Context, user *models.User, genres []string) error {
	return model.Update(ctx, user, db.Values{
		"onboarding_genres": db.NewJSON(genres),
	})
}

func (r *TasteRepository) TopTracksForUser(ctx context.Context, userID int64, since time.Time, limit int) ([]models.Track, error) {
	type trackScoreRow struct {
		TrackID    int64   `json:"track_id"`
		TotalScore float64 `json:"total_score"`
	}

	rows, err := db.Table("listening_histories").
		Select("track_id").
		SelectRaw("SUM(interaction_score) AS total_score").
		WhereEq("user_id", userID).
		WhereGt("event_at", since).
		GroupBy("track_id").
		HavingRaw("SUM(interaction_score) > ?", 0).
		OrderByDesc("total_score").
		OrderByDesc("track_id").
		Limit(limit).
		Get[trackScoreRow](ctx)
	if err != nil {
		return nil, err
	}
	if len(rows) == 0 {
		return []models.Track{}, nil
	}

	ids := make([]int64, len(rows))
	for i, row := range rows {
		ids[i] = row.TrackID
	}

	tracks, err := model.Query[models.Track]().
		WhereEq("is_published", true).
		FindMany(ctx, ids)
	if err != nil {
		return nil, err
	}

	byID := make(map[int64]models.Track, len(tracks))
	for _, t := range tracks {
		byID[t.ID] = t
	}

	ordered := make([]models.Track, 0, len(rows))
	for _, row := range rows {
		if t, ok := byID[row.TrackID]; ok {
			ordered = append(ordered, t)
		}
	}
	return ordered, nil
}
