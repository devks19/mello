package repository

import (
	"context"
	"math"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type CollaborativeRepository struct{}

func NewCollaborativeRepository() *CollaborativeRepository {
	return &CollaborativeRepository{}
}

func (r *CollaborativeRepository) RecomputeCooccurrences(ctx context.Context, minUsers int) (int, error) {
	if minUsers < 1 {
		minUsers = 1
	}

	type pairRow struct {
		TrackID           int64 `json:"track_id"`
		RelatedTrackID    int64 `json:"related_track_id"`
		SharedUsersCount  int   `json:"shared_users_count"`
		TrackUsersCount   int   `json:"track_users_count"`
		RelatedUsersCount int   `json:"related_users_count"`
	}

	query := `
		WITH positive_user_tracks AS (
			SELECT user_id, track_id FROM user_track_interactions
			WHERE is_liked = true OR is_saved = true OR playlist_add_count > 0
			UNION
			SELECT user_id, track_id FROM listening_histories
			GROUP BY user_id, track_id
			HAVING SUM(interaction_score) > 0
		),
		track_counts AS (
			SELECT track_id, COUNT(DISTINCT user_id) AS users_count
			FROM positive_user_tracks
			GROUP BY track_id
			HAVING COUNT(DISTINCT user_id) >= ?
		)
		SELECT
			a.track_id AS track_id,
			b.track_id AS related_track_id,
			COUNT(DISTINCT a.user_id) AS shared_users_count,
			tca.users_count AS track_users_count,
			tcb.users_count AS related_users_count
		FROM positive_user_tracks a
		INNER JOIN positive_user_tracks b ON a.user_id = b.user_id AND a.track_id < b.track_id
		INNER JOIN track_counts tca ON tca.track_id = a.track_id
		INNER JOIN track_counts tcb ON tcb.track_id = b.track_id
		GROUP BY a.track_id, b.track_id, tca.users_count, tcb.users_count
		HAVING COUNT(DISTINCT a.user_id) >= ?
	`

	pairs, err := db.Select[pairRow](ctx, query, minUsers, minUsers)
	if err != nil {
		return 0, err
	}

	now := date.Now(ctx)
	rows := make([]db.Values, 0, len(pairs)*2)
	for _, p := range pairs {
		denom := math.Sqrt(float64(p.TrackUsersCount) * float64(p.RelatedUsersCount))
		if denom <= 0 {
			continue
		}
		cosine := min(1.0, max(0.0, float64(p.SharedUsersCount)/denom))
		rows = append(rows,
			db.Values{
				"track_id":            p.TrackID,
				"related_track_id":    p.RelatedTrackID,
				"shared_users_count":  p.SharedUsersCount,
				"track_users_count":   p.TrackUsersCount,
				"related_users_count": p.RelatedUsersCount,
				"cosine_score":        cosine,
				"created_at":          now,
				"updated_at":          now,
			},
			db.Values{
				"track_id":            p.RelatedTrackID,
				"related_track_id":    p.TrackID,
				"shared_users_count":  p.SharedUsersCount,
				"track_users_count":   p.RelatedUsersCount,
				"related_users_count": p.TrackUsersCount,
				"cosine_score":        cosine,
				"created_at":          now,
				"updated_at":          now,
			},
		)
	}

	if err := db.Transaction(ctx, func(tx context.Context) error {
		if _, dErr := db.Table("track_cooccurrences").Delete(tx); dErr != nil {
			return dErr
		}
		if len(rows) == 0 {
			return nil
		}
		const chunkSize = 200
		for start := 0; start < len(rows); start += chunkSize {
			end := min(len(rows), start+chunkSize)
			if _, uErr := db.Table("track_cooccurrences").Upsert(tx, rows[start:end], []string{"track_id", "related_track_id"}, nil); uErr != nil {
				return uErr
			}
		}
		return nil
	}); err != nil {
		return 0, err
	}

	return len(pairs), nil
}

func (r *CollaborativeRepository) ListRelatedForSeedTracks(
	ctx context.Context,
	seedTrackIDs []int64,
	limit int,
) ([]models.TrackCooccurrence, error) {
	if len(seedTrackIDs) == 0 {
		return nil, nil
	}

	return model.Query[models.TrackCooccurrence]().
		With("related_track").
		WhereIn("track_id", seedTrackIDs).
		HasWhere("related_track", func(tq *model.Builder[models.Track]) *model.Builder[models.Track] {
			return tq.WhereEq("is_published", true)
		}).
		OrderByDesc("cosine_score").
		OrderBy("related_track_id").
		Limit(limit).
		Get(ctx)
}
