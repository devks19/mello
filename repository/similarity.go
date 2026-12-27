package repository

import (
	"context"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type SimilarityRepository struct{}

func NewSimilarityRepository() *SimilarityRepository {
	return &SimilarityRepository{}
}

func (r *SimilarityRepository) ReplaceAllPairsForTrack(ctx context.Context, trackID int64, pairs []models.TrackSimilarity) error {
	now := date.Now(ctx)
	return db.Transaction(ctx, func(tx context.Context) error {
		if _, err := db.Table("track_similarities").
			WhereEq("track_id", trackID).
			OrWhereEq("similar_track_id", trackID).
			Delete(tx); err != nil {
			return err
		}
		if len(pairs) == 0 {
			return nil
		}

		rows := make([]db.Values, 0, len(pairs)*2)
		for _, p := range pairs {
			rows = append(rows,
				db.Values{
					"track_id":         p.TrackID,
					"similar_track_id": p.SimilarTrackID,
					"genre_score":      p.GenreScore,
					"tag_score":        p.TagScore,
					"artist_score":     p.ArtistScore,
					"language_score":   p.LanguageScore,
					"mood_score":       p.MoodScore,
					"bpm_score":        p.BPMScore,
					"similarity_score": p.SimilarityScore,
					"created_at":       now,
					"updated_at":       now,
				},
				db.Values{
					"track_id":         p.SimilarTrackID,
					"similar_track_id": p.TrackID,
					"genre_score":      p.GenreScore,
					"tag_score":        p.TagScore,
					"artist_score":     p.ArtistScore,
					"language_score":   p.LanguageScore,
					"mood_score":       p.MoodScore,
					"bpm_score":        p.BPMScore,
					"similarity_score": p.SimilarityScore,
					"created_at":       now,
					"updated_at":       now,
				},
			)
		}

		const chunkSize = 200
		for start := 0; start < len(rows); start += chunkSize {
			end := min(len(rows), start+chunkSize)
			if _, err := db.Table("track_similarities").Upsert(tx, rows[start:end], []string{"track_id", "similar_track_id"}, nil); err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *SimilarityRepository) UpsertPairs(ctx context.Context, pairs []models.TrackSimilarity) error {
	if len(pairs) == 0 {
		return nil
	}
	now := date.Now(ctx)
	rows := make([]db.Values, 0, len(pairs)*2)
	for _, p := range pairs {
		rows = append(rows,
			db.Values{
				"track_id":         p.TrackID,
				"similar_track_id": p.SimilarTrackID,
				"genre_score":      p.GenreScore,
				"tag_score":        p.TagScore,
				"artist_score":     p.ArtistScore,
				"language_score":   p.LanguageScore,
				"mood_score":       p.MoodScore,
				"bpm_score":        p.BPMScore,
				"similarity_score": p.SimilarityScore,
				"created_at":       now,
				"updated_at":       now,
			},
			db.Values{
				"track_id":         p.SimilarTrackID,
				"similar_track_id": p.TrackID,
				"genre_score":      p.GenreScore,
				"tag_score":        p.TagScore,
				"artist_score":     p.ArtistScore,
				"language_score":   p.LanguageScore,
				"mood_score":       p.MoodScore,
				"bpm_score":        p.BPMScore,
				"similarity_score": p.SimilarityScore,
				"created_at":       now,
				"updated_at":       now,
			},
		)
	}

	return db.Transaction(ctx, func(tx context.Context) error {
		const chunkSize = 200
		for start := 0; start < len(rows); start += chunkSize {
			end := min(len(rows), start+chunkSize)
			if _, err := db.Table("track_similarities").Upsert(tx, rows[start:end], []string{"track_id", "similar_track_id"}, nil); err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *SimilarityRepository) ListSimilar(
	ctx context.Context,
	trackID int64,
	minThreshold float64,
	hasCursor bool,
	cursorScore float64,
	cursorSimilarTrackID int64,
	limit int,
) ([]models.TrackSimilarity, error) {
	q := model.Query[models.TrackSimilarity]().
		With("similar_track").
		WhereEq("track_id", trackID).
		Where("similar_track_id", "!=", trackID).
		Where("similarity_score", ">=", minThreshold).
		HasWhere("similar_track", func(tq *model.Builder[models.Track]) *model.Builder[models.Track] {
			return tq.WhereEq("is_published", true)
		})

	if hasCursor {
		q = q.WhereRaw(
			"(similarity_score < ? OR (similarity_score = ? AND similar_track_id > ?))",
			cursorScore,
			cursorScore,
			cursorSimilarTrackID,
		)
	}

	return q.OrderByDesc("similarity_score").
		OrderBy("similar_track_id").
		Limit(limit).
		Get(ctx)
}

func (r *SimilarityRepository) ListTopForSeedTracks(
	ctx context.Context,
	seedTrackIDs []int64,
	minThreshold float64,
	limit int,
) ([]models.TrackSimilarity, error) {
	if len(seedTrackIDs) == 0 {
		return nil, nil
	}

	return model.Query[models.TrackSimilarity]().
		With("similar_track").
		WhereIn("track_id", seedTrackIDs).
		Where("similarity_score", ">=", minThreshold).
		HasWhere("similar_track", func(tq *model.Builder[models.Track]) *model.Builder[models.Track] {
			return tq.WhereEq("is_published", true)
		}).
		OrderByDesc("similarity_score").
		OrderBy("similar_track_id").
		Limit(limit).
		Get(ctx)
}
