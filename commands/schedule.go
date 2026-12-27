package commands

import (
	"context"

	"go.laravel.com/queue"
	"go.laravel.com/schedule"

	"app/jobs"
)

func Schedule(ctx context.Context, s *schedule.Schedule) {
	s.Command("inspire").Hourly()

	s.Call("recommendation:expire-batches", func(ctx context.Context) error {
		_, err := queue.Dispatch(ctx, jobs.ExpireRecommendationBatches{})
		return err
	}).EveryTenMinutes()

	s.Call("recommendation:recalculate-preferences", func(ctx context.Context) error {
		_, err := queue.Dispatch(ctx, jobs.RecalculateAllPreferences{})
		return err
	}).Hourly()

	s.Call("recommendation:recalculate-similarity-and-collab", func(ctx context.Context) error {
		if _, err := queue.Dispatch(ctx, jobs.CalculateTrackSimilarity{TrackID: 0}); err != nil {
			return err
		}
		_, err := queue.Dispatch(ctx, jobs.CalculateTrackCooccurrence{})
		return err
	}).Hourly()

	s.Call("recommendation:prune-old-history", func(ctx context.Context) error {
		_, err := queue.Dispatch(ctx, jobs.CleanupListeningHistory{})
		return err
	}).Daily()
}
