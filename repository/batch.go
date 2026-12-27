package repository

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type GeneratedCandidateItem struct {
	TrackID int64
	Score   float64
	Source  string
}

type RecommendationBatchRepository struct{}

func NewRecommendationBatchRepository() *RecommendationBatchRepository {
	return &RecommendationBatchRepository{}
}

func (r *RecommendationBatchRepository) ConsumeOrGenerateFeedPage(
	ctx context.Context,
	userID int64,
	requestedBatchID int64,
	afterPosition int,
	limit int,
	batchExpiration time.Duration,
	generateFn func(tx context.Context, recentlyServedTrackIDs map[int64]struct{}) ([]GeneratedCandidateItem, error),
) (items []models.RecommendationBatchItem, activeBatchID int64, hasMore bool, err error) {
	err = db.Transaction(ctx, func(tx context.Context) error {
		// Serialize batch generation & consumption per user so concurrent scroll requests never serve duplicates.
		if _, lockErr := db.Table("users").WhereEq("id", userID).LockForUpdate().Value[int64](tx, "id"); lockErr != nil {
			return lockErr
		}

		now := date.Now(tx)
		var batch *models.RecommendationBatch

		if requestedBatchID > 0 {
			found, fErr := model.Query[models.RecommendationBatch]().
				WhereEq("id", requestedBatchID).
				WhereEq("user_id", userID).
				First(tx)
			if fErr == nil {
				if found.ExpiresAt.After(now) && found.Status == "active" {
					batch = &found
				} else if found.Status == "active" {
					_ = model.Update(tx, &found, db.Values{"status": "expired"})
				}
			} else if !db.IsNotFound(fErr) {
				return fErr
			}
		} else {
			found, fErr := model.Query[models.RecommendationBatch]().
				WhereEq("user_id", userID).
				WhereEq("status", "active").
				WhereGt("expires_at", now).
				OrderByDesc("id").
				First(tx)
			if fErr == nil {
				batch = &found
			} else if !db.IsNotFound(fErr) {
				return fErr
			}
		}

		var unserved []models.RecommendationBatchItem
		if batch != nil {
			var qErr error
			unserved, qErr = r.fetchUnservedItems(tx, batch.ID, afterPosition, limit+1)
			if qErr != nil {
				return qErr
			}
			if len(unserved) == 0 {
				_ = model.Update(tx, batch, db.Values{"status": "exhausted"})
				batch = nil
			}
		}

		if batch == nil {
			servedSet, sErr := r.recentlyServedSet(tx, userID, now.Add(-batchExpiration))
			if sErr != nil {
				return sErr
			}

			candidates, genErr := generateFn(tx, servedSet)
			if genErr != nil {
				return genErr
			}

			if len(candidates) == 0 {
				items = []models.RecommendationBatchItem{}
				activeBatchID = 0
				hasMore = false
				return nil
			}

			// Mark any lingering active batches for this user as exhausted before creating the next batch.
			if _, uErr := db.Table("recommendation_batches").
				WhereEq("user_id", userID).
				WhereEq("status", "active").
				Update(tx, db.Values{"status": "exhausted", "updated_at": now}); uErr != nil {
				return uErr
			}

			newBatch := models.RecommendationBatch{
				UserID:      userID,
				Status:      "active",
				GeneratedAt: now,
				ExpiresAt:   now.Add(batchExpiration),
			}
			if cErr := model.Create(tx, &newBatch); cErr != nil {
				return cErr
			}

			rows := make([]db.Values, len(candidates))
			for i, cand := range candidates {
				rows[i] = db.Values{
					"batch_id":             newBatch.ID,
					"track_id":             cand.TrackID,
					"position":             i + 1,
					"recommendation_score": cand.Score,
					"source":               cand.Source,
					"created_at":           now,
				}
			}
			const chunkSize = 200
			for start := 0; start < len(rows); start += chunkSize {
				end := min(len(rows), start+chunkSize)
				if iErr := db.Table("recommendation_batch_items").Insert(tx, rows[start:end]...); iErr != nil {
					return iErr
				}
			}

			batch = &newBatch
			var qErr error
			unserved, qErr = r.fetchUnservedItems(tx, batch.ID, 0, limit+1)
			if qErr != nil {
				return qErr
			}
		}

		if len(unserved) > limit {
			hasMore = true
			items = unserved[:limit]
		} else {
			hasMore = false
			items = unserved
		}

		if len(items) > 0 {
			servedIDs := make([]int64, len(items))
			for i := range items {
				servedIDs[i] = items[i].ID
				t := now
				items[i].ServedAt = &t
			}
			if _, uErr := db.Table("recommendation_batch_items").
				WhereIn("id", servedIDs).
				Update(tx, db.Values{"served_at": now}); uErr != nil {
				return uErr
			}
		}

		if !hasMore && batch != nil {
			_ = model.Update(tx, batch, db.Values{"status": "exhausted"})
		}

		activeBatchID = batch.ID
		return nil
	})
	return items, activeBatchID, hasMore, err
}

func (r *RecommendationBatchRepository) fetchUnservedItems(
	ctx context.Context,
	batchID int64,
	afterPosition int,
	limit int,
) ([]models.RecommendationBatchItem, error) {
	return model.Query[models.RecommendationBatchItem]().
		With("track").
		WhereEq("batch_id", batchID).
		WhereNull("served_at").
		Where("position", ">", afterPosition).
		HasWhere("track", func(tq *model.Builder[models.Track]) *model.Builder[models.Track] {
			return tq.WhereEq("is_published", true)
		}).
		OrderBy("position").
		Limit(limit).
		Get(ctx)
}

func (r *RecommendationBatchRepository) recentlyServedSet(ctx context.Context, userID int64, since time.Time) (map[int64]struct{}, error) {
	type idRow struct {
		TrackID int64 `json:"track_id"`
	}
	rows, err := db.Select[idRow](
		ctx,
		`SELECT DISTINCT rbi.track_id
		 FROM recommendation_batch_items rbi
		 INNER JOIN recommendation_batches rb ON rb.id = rbi.batch_id
		 WHERE rb.user_id = ? AND rbi.served_at IS NOT NULL AND rbi.served_at >= ?`,
		userID,
		since,
	)
	if err != nil {
		return nil, err
	}
	out := make(map[int64]struct{}, len(rows))
	for _, row := range rows {
		out[row.TrackID] = struct{}{}
	}
	return out, nil
}

func (r *RecommendationBatchRepository) ExpireOldBatches(ctx context.Context, now time.Time) (int64, error) {
	return db.Table("recommendation_batches").
		WhereEq("status", "active").
		Where("expires_at", "<=", now).
		Update(ctx, db.Values{"status": "expired", "updated_at": now})
}
