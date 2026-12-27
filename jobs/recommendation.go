package jobs

import (
	"context"

	"go.laravel.com/model"

	"app/models"
	"app/services"
)

type UpdateUserPreferences struct {
	UserID int64
}

func (UpdateUserPreferences) JobName() string { return "recommendation.update_user_preferences" }

func (j UpdateUserPreferences) Handle(ctx context.Context) error {
	return services.From(ctx).UserTaste.RecalculateUserPreferences(ctx, j.UserID)
}

type CalculateTrackSimilarity struct {
	TrackID int64
}

func (CalculateTrackSimilarity) JobName() string { return "recommendation.calculate_track_similarity" }

func (j CalculateTrackSimilarity) Handle(ctx context.Context) error {
	if j.TrackID <= 0 {
		return services.From(ctx).ContentSimilarity.RecalculateAll(ctx)
	}
	return services.From(ctx).ContentSimilarity.RecalculateForTrack(ctx, j.TrackID)
}

type CalculateTrackCooccurrence struct{}

func (CalculateTrackCooccurrence) JobName() string {
	return "recommendation.calculate_track_cooccurrence"
}

func (CalculateTrackCooccurrence) Handle(ctx context.Context) error {
	_, err := services.From(ctx).CollaborativeFilter.RecalculateCooccurrences(ctx)
	return err
}

type GenerateRecommendationBatch struct {
	UserID int64
}

func (GenerateRecommendationBatch) JobName() string {
	return "recommendation.generate_recommendation_batch"
}

func (j GenerateRecommendationBatch) Handle(ctx context.Context) error {
	user, err := model.Find[models.User](ctx, j.UserID)
	if err != nil {
		return err
	}
	svc := services.From(ctx)
	_, err = svc.Engine.GetHomeFeed(ctx, &user, "", svc.Config.DefaultPageSize)
	return err
}

type ExpireRecommendationBatches struct{}

func (ExpireRecommendationBatches) JobName() string {
	return "recommendation.expire_recommendation_batches"
}

func (ExpireRecommendationBatches) Handle(ctx context.Context) error {
	_, err := services.From(ctx).Engine.ExpireOldBatches(ctx)
	return err
}

type RecalculateAllPreferences struct{}

func (RecalculateAllPreferences) JobName() string {
	return "recommendation.recalculate_all_preferences"
}

func (RecalculateAllPreferences) Handle(ctx context.Context) error {
	_, err := services.From(ctx).UserTaste.RecalculateAllUsers(ctx)
	return err
}

type CleanupListeningHistory struct{}

func (CleanupListeningHistory) JobName() string { return "recommendation.cleanup_listening_history" }

func (CleanupListeningHistory) Handle(ctx context.Context) error {
	_, err := services.From(ctx).Listening.PruneOldRecords(ctx)
	return err
}
