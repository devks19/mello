package service

import (
	"context"

	"app/entity"
	"app/repository"
)

type CollaborativeFilterService struct {
	repo *repository.CollaborativeRepository
	cfg  entity.RecommendationConfig
}

func NewCollaborativeFilterService(repo *repository.CollaborativeRepository, cfg entity.RecommendationConfig) *CollaborativeFilterService {
	return &CollaborativeFilterService{repo: repo, cfg: cfg}
}

func (s *CollaborativeFilterService) RecalculateCooccurrences(ctx context.Context) (int, error) {
	return s.repo.RecomputeCooccurrences(ctx, s.cfg.MinCollaborativeUsers)
}

func (s *CollaborativeFilterService) RelatedScoresForSeeds(ctx context.Context, seedTrackIDs []int64, limit int) (map[int64]float64, error) {
	rows, err := s.repo.ListRelatedForSeedTracks(ctx, seedTrackIDs, limit)
	if err != nil {
		return nil, err
	}

	scores := make(map[int64]float64, len(rows))
	for _, row := range rows {
		if row.RelatedTrack == nil || !row.RelatedTrack.IsPublished {
			continue
		}
		if cur, ok := scores[row.RelatedTrackID]; !ok || row.CosineScore > cur {
			scores[row.RelatedTrackID] = row.CosineScore
		}
	}
	return scores, nil
}
