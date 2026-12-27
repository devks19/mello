package repository

import (
	"context"

	"go.laravel.com/date"
	"go.laravel.com/db"

	"app/entity"
)

type AnalyticsRepository struct{}

func NewAnalyticsRepository() *AnalyticsRepository {
	return &AnalyticsRepository{}
}

func (r *AnalyticsRepository) RecordImpressions(ctx context.Context, userID *int64, items []RecommendationImpressionRow, source string) error {
	if len(items) == 0 {
		return nil
	}
	now := date.Now(ctx)
	rows := make([]db.Values, len(items))
	for i, it := range items {
		rows[i] = db.Values{
			"user_id":                    userID,
			"track_id":                   it.TrackID,
			"batch_item_id":              it.BatchItemID,
			"event_type":                 "impression",
			"completion_percentage":      0,
			"listening_duration_seconds": 0,
			"source":                     source,
			"created_at":                 now,
		}
	}
	return db.Table("recommendation_analytics_events").Insert(ctx, rows...)
}

type RecommendationImpressionRow struct {
	TrackID     int64
	BatchItemID *int64
}

func (r *AnalyticsRepository) RecordEvent(
	ctx context.Context,
	userID *int64,
	trackID int64,
	eventType string,
	completionPct float64,
	listeningDuration float64,
	source string,
) error {
	now := date.Now(ctx)
	return db.Table("recommendation_analytics_events").Insert(ctx, db.Values{
		"user_id":                    userID,
		"track_id":                   trackID,
		"event_type":                 eventType,
		"completion_percentage":      completionPct,
		"listening_duration_seconds": listeningDuration,
		"source":                     source,
		"created_at":                 now,
	})
}

func (r *AnalyticsRepository) Summarize(ctx context.Context) (entity.RecommendationAnalyticsSummary, error) {
	type countRow struct {
		EventType string  `json:"event_type"`
		Cnt       int64   `json:"cnt"`
		AvgDur    float64 `json:"avg_dur"`
	}

	rows, err := db.Select[countRow](
		ctx,
		`SELECT event_type, COUNT(*) AS cnt, COALESCE(AVG(listening_duration_seconds), 0) AS avg_dur
		 FROM recommendation_analytics_events
		 GROUP BY event_type`,
	)
	if err != nil {
		return entity.RecommendationAnalyticsSummary{}, err
	}

	var out entity.RecommendationAnalyticsSummary
	var totalPlayDuration float64
	var playDurationEvents int64

	for _, row := range rows {
		switch row.EventType {
		case "impression":
			out.Impressions = row.Cnt
		case "click":
			out.Clicks = row.Cnt
		case "play_start":
			out.PlayStarts = row.Cnt
			if row.AvgDur > 0 {
				totalPlayDuration += row.AvgDur * float64(row.Cnt)
				playDurationEvents += row.Cnt
			}
		case "complete":
			out.Completions = row.Cnt
			if row.AvgDur > 0 {
				totalPlayDuration += row.AvgDur * float64(row.Cnt)
				playDurationEvents += row.Cnt
			}
		case "skip":
			out.Skips = row.Cnt
		case "like":
			out.Likes = row.Cnt
		case "save":
			out.Saves = row.Cnt
		case "playlist_add":
			out.PlaylistAdds = row.Cnt
		case "repeat":
			out.Repeats = row.Cnt
			if row.AvgDur > 0 {
				totalPlayDuration += row.AvgDur * float64(row.Cnt)
				playDurationEvents += row.Cnt
			}
		}
	}

	if out.Impressions > 0 {
		out.ClickThroughRate = float64(out.Clicks) / float64(out.Impressions)
		out.RecommendationToPlayRate = float64(out.PlayStarts) / float64(out.Impressions)
	}
	if playDurationEvents > 0 {
		out.AverageListeningDuration = totalPlayDuration / float64(playDurationEvents)
	}
	if out.PlayStarts > 0 {
		out.CompletionRate = float64(out.Completions) / float64(out.PlayStarts)
		out.SkipRate = float64(out.Skips) / float64(out.PlayStarts)
		out.RepeatListeningRate = float64(out.Repeats) / float64(out.PlayStarts)
	}

	return out, nil
}

func (r *AnalyticsRepository) PerformanceReport(ctx context.Context, limit int) (entity.RecommendationPerformanceReport, error) {
	if limit <= 0 || limit > 5 {
		limit = 5
	}

	songsPerformed, err := db.Select[entity.SongPerformanceStat](
		ctx,
		`SELECT
			t.uuid::text AS track_uuid,
			t.title,
			t.artist,
			t.genre,
			COALESCE(hist.plays, 0) AS plays,
			COALESCE(hist.completions, 0) AS completions,
			COALESCE(uti.skips, 0) AS skips,
			COALESCE(uti.likes, 0) AS likes,
			COALESCE(hist.avg_completion_pct, 0) AS avg_completion_pct,
			COALESCE(hist.performance_score, 0) AS performance_score
		 FROM tracks t
		 LEFT JOIN (
			SELECT
				track_id,
				COUNT(*) FILTER (WHERE event_type IN ('play', 'complete', 'repeat')) AS plays,
				COUNT(*) FILTER (WHERE event_type = 'complete') AS completions,
				COALESCE(AVG(completion_percentage) FILTER (WHERE track_duration_seconds > 0), 0) AS avg_completion_pct,
				COALESCE(SUM(interaction_score), 0) AS performance_score
			FROM listening_histories
			GROUP BY track_id
		 ) hist ON hist.track_id = t.id
		 LEFT JOIN (
			SELECT
				track_id,
				COALESCE(SUM(skip_count), 0) AS skips,
				COUNT(*) FILTER (WHERE is_liked) AS likes
			FROM user_track_interactions
			GROUP BY track_id
		 ) uti ON uti.track_id = t.id
		 WHERE t.is_published = true
		 ORDER BY performance_score DESC, completions DESC, plays DESC, t.play_count DESC, t.id ASC
		 LIMIT $1`,
		limit,
	)
	if err != nil {
		return entity.RecommendationPerformanceReport{}, err
	}

	genresPerformed, err := db.Select[entity.GenrePerformanceStat](
		ctx,
		`SELECT
			t.genre,
			COUNT(DISTINCT t.id) AS track_count,
			COALESCE(SUM(COALESCE(hist.plays, 0)), 0) AS plays,
			COALESCE(SUM(COALESCE(hist.completions, 0)), 0) AS completions,
			COALESCE(SUM(COALESCE(uti.skips, 0)), 0) AS skips,
			COALESCE(SUM(COALESCE(uti.likes, 0)), 0) AS likes,
			COALESCE(SUM(COALESCE(hist.total_score, 0)), 0) AS total_score
		 FROM tracks t
		 LEFT JOIN (
			SELECT
				track_id,
				COUNT(*) FILTER (WHERE event_type IN ('play', 'complete', 'repeat')) AS plays,
				COUNT(*) FILTER (WHERE event_type = 'complete') AS completions,
				COALESCE(SUM(interaction_score), 0) AS total_score
			FROM listening_histories
			GROUP BY track_id
		 ) hist ON hist.track_id = t.id
		 LEFT JOIN (
			SELECT
				track_id,
				COALESCE(SUM(skip_count), 0) AS skips,
				COUNT(*) FILTER (WHERE is_liked) AS likes
			FROM user_track_interactions
			GROUP BY track_id
		 ) uti ON uti.track_id = t.id
		 WHERE t.is_published = true AND t.genre <> ''
		 GROUP BY t.genre
		 ORDER BY total_score DESC, plays DESC, likes DESC, track_count DESC, t.genre ASC
		 LIMIT $1`,
		limit,
	)
	if err != nil {
		return entity.RecommendationPerformanceReport{}, err
	}

	topTastes, err := db.Select[entity.TopTasteStat](
		ctx,
		`SELECT category, name, listeners_count, avg_score, total_score
		 FROM (
			SELECT
				'Genre' AS category,
				genre AS name,
				COUNT(DISTINCT user_id) AS listeners_count,
				COALESCE(AVG(normalized_score), 0) AS avg_score,
				COALESCE(SUM(decayed_score), 0) AS total_score
			FROM user_genre_preferences
			GROUP BY genre
			UNION ALL
			SELECT
				'Artist' AS category,
				artist AS name,
				COUNT(DISTINCT user_id) AS listeners_count,
				COALESCE(AVG(normalized_score), 0) AS avg_score,
				COALESCE(SUM(decayed_score), 0) AS total_score
			FROM user_artist_preferences
			GROUP BY artist
		 ) combined
		 ORDER BY total_score DESC, listeners_count DESC, avg_score DESC, name ASC
		 LIMIT $1`,
		limit,
	)
	if err != nil {
		return entity.RecommendationPerformanceReport{}, err
	}

	topSongs, err := db.Select[entity.TopSongStat](
		ctx,
		`SELECT
			t.uuid::text AS track_uuid,
			t.title,
			t.artist,
			t.genre,
			t.play_count,
			COALESCE(COUNT(*) FILTER (WHERE uti.is_liked), 0) AS likes,
			COALESCE(COUNT(*) FILTER (WHERE uti.is_saved), 0) AS saves,
			COALESCE(SUM(uti.play_count), 0) AS interaction_plays
		 FROM tracks t
		 LEFT JOIN user_track_interactions uti ON uti.track_id = t.id
		 WHERE t.is_published = true
		 GROUP BY t.id, t.uuid, t.title, t.artist, t.genre, t.play_count
		 ORDER BY t.play_count DESC, likes DESC, interaction_plays DESC, t.id ASC
		 LIMIT $1`,
		limit,
	)
	if err != nil {
		return entity.RecommendationPerformanceReport{}, err
	}

	return entity.RecommendationPerformanceReport{
		SongsPerformed:  songsPerformed,
		GenresPerformed: genresPerformed,
		TopTastes:       topTastes,
		TopSongs:        topSongs,
	}, nil
}
