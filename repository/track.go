package repository

import (
	"context"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/entity"
	"app/models"
)

type TrackRepository struct{}

func NewTrackRepository() *TrackRepository {
	return &TrackRepository{}
}

func (r *TrackRepository) ListAllOrdered(ctx context.Context) ([]models.Track, error) {
	return model.Query[models.Track]().OrderBy("id").Get(ctx)
}

func (r *TrackRepository) ListPublished(ctx context.Context) ([]models.Track, error) {
	return model.Query[models.Track]().WhereEq("is_published", true).OrderBy("id").Get(ctx)
}

func (r *TrackRepository) ListAllLatest(ctx context.Context) ([]models.Track, error) {
	return model.Query[models.Track]().Latest("id").Get(ctx)
}

func (r *TrackRepository) FindByID(ctx context.Context, id int64) (models.Track, error) {
	return model.Find[models.Track](ctx, id)
}

func (r *TrackRepository) Create(ctx context.Context, track *models.Track) error {
	return model.Create(ctx, track)
}

func (r *TrackRepository) Update(ctx context.Context, track *models.Track, values db.Values) error {
	return model.Update(ctx, track, values)
}

func (r *TrackRepository) Delete(ctx context.Context, track *models.Track) error {
	return model.Delete(ctx, track)
}

func (r *TrackRepository) RecordUniqueUserPlay(ctx context.Context, track *models.Track, userID int64) (int, bool, error) {
	now := date.Now(ctx)
	var uniqueCount int
	var inserted int64

	err := db.Transaction(ctx, func(tx context.Context) error {
		var txErr error
		inserted, txErr = db.Table("track_user_plays").InsertOrIgnore(tx, db.Values{
			"track_id":         track.ID,
			"user_id":          userID,
			"position_seconds": 0,
			"created_at":       now,
			"updated_at":       now,
		})
		if txErr != nil {
			return txErr
		}

		uniqueCount, txErr = db.Table("track_user_plays").
			WhereEq("track_id", track.ID).
			Count(tx)
		if txErr != nil {
			return txErr
		}

		if inserted > 0 || track.PlayCount != int64(uniqueCount) {
			return model.Update(tx, track, db.Values{"play_count": int64(uniqueCount)})
		}
		return nil
	})
	if err != nil {
		return 0, false, err
	}

	return uniqueCount, inserted > 0, nil
}

func (r *TrackRepository) UpsertUserProgress(ctx context.Context, trackID, userID int64, pos float64) error {
	now := date.Now(ctx)
	_, err := db.Table("track_user_plays").Upsert(ctx,
		[]db.Values{{
			"track_id":         trackID,
			"user_id":          userID,
			"position_seconds": pos,
			"created_at":       now,
			"updated_at":       now,
		}},
		[]string{"track_id", "user_id"},
		[]string{"position_seconds", "updated_at"},
	)
	return err
}

func (r *TrackRepository) FindLastPlayedForUser(ctx context.Context, userID int64, catalog []models.Track) (*entity.LastPlayedState, error) {
	type lastPlayRow struct {
		TrackID         int64   `json:"track_id"`
		PositionSeconds float64 `json:"position_seconds"`
	}

	row, err := db.Table("track_user_plays").
		Select("track_id", "position_seconds").
		WhereEq("user_id", userID).
		OrderByRaw("COALESCE(updated_at, created_at) DESC").
		First[lastPlayRow](ctx)
	if err != nil {
		if db.IsNotFound(err) {
			return nil, nil
		}
		return nil, err
	}

	for _, t := range catalog {
		if t.ID == row.TrackID {
			return &entity.LastPlayedState{
				Track:           t,
				PositionSeconds: row.PositionSeconds,
			}, nil
		}
	}

	track, err := model.Find[models.Track](ctx, row.TrackID)
	if err != nil {
		if db.IsNotFound(err) {
			return nil, nil
		}
		return nil, err
	}

	return &entity.LastPlayedState{
		Track:           track,
		PositionSeconds: row.PositionSeconds,
	}, nil
}
