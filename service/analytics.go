package service

import (
	"context"

	"app/entity"
	"app/repository"
)

type AnalyticsService struct {
	repo *repository.AnalyticsRepository
}

func NewAnalyticsService(repo *repository.AnalyticsRepository) *AnalyticsService {
	return &AnalyticsService{repo: repo}
}

func (s *AnalyticsService) RecordImpressions(ctx context.Context, userID int64, items []repository.RecommendationImpressionRow, source string) error {
	return s.repo.RecordImpressions(ctx, &userID, items, source)
}

func (s *AnalyticsService) RecordEvent(
	ctx context.Context,
	userID *int64,
	trackID int64,
	eventType string,
	completionPct float64,
	listeningDuration float64,
	source string,
) error {
	return s.repo.RecordEvent(ctx, userID, trackID, eventType, completionPct, listeningDuration, source)
}

func (s *AnalyticsService) Summarize(ctx context.Context) (entity.RecommendationAnalyticsSummary, error) {
	return s.repo.Summarize(ctx)
}

func (s *AnalyticsService) PerformanceReport(ctx context.Context, limit int) (entity.RecommendationPerformanceReport, error) {
	return s.repo.PerformanceReport(ctx, limit)
}
