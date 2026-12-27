package service

import (
	"context"
	"encoding/base64"
	"fmt"
	"strconv"
	"strings"

	"go.laravel.com/date"

	"app/entity"
	"app/models"
	"app/repository"
)

type RecommendationEngineService struct {
	batches    *repository.RecommendationBatchRepository
	candidates *CandidateGeneratorService
	ranking    *RecommendationRankingService
	diversity  *DiversityService
	analytics  *AnalyticsService
	cfg        entity.RecommendationConfig
}

func NewRecommendationEngineService(
	batches *repository.RecommendationBatchRepository,
	candidates *CandidateGeneratorService,
	ranking *RecommendationRankingService,
	diversity *DiversityService,
	analytics *AnalyticsService,
	cfg entity.RecommendationConfig,
) *RecommendationEngineService {
	return &RecommendationEngineService{
		batches:    batches,
		candidates: candidates,
		ranking:    ranking,
		diversity:  diversity,
		analytics:  analytics,
		cfg:        cfg,
	}
}

func (s *RecommendationEngineService) GetHomeFeed(
	ctx context.Context,
	user *models.User,
	cursor string,
	limit int,
) (entity.HomeFeedPage, error) {
	if limit <= 0 {
		limit = s.cfg.DefaultPageSize
	}
	if limit > s.cfg.MaxPageSize {
		limit = s.cfg.MaxPageSize
	}

	batchID, afterPos, err := decodeBatchCursor(cursor)
	if err != nil {
		return entity.HomeFeedPage{}, entity.NewValidationError("cursor", "Invalid feed cursor.")
	}

	items, activeBatchID, hasMore, err := s.batches.ConsumeOrGenerateFeedPage(
		ctx,
		user.ID,
		batchID,
		afterPos,
		limit,
		s.cfg.BatchExpiration,
		func(tx context.Context, recentlyServed map[int64]struct{}) ([]repository.GeneratedCandidateItem, error) {
			cctx, gErr := s.candidates.GenerateForUser(tx, user, recentlyServed)
			if gErr != nil {
				return nil, gErr
			}
			ranked := s.ranking.Rank(cctx, date.Now(tx))
			return s.diversity.SelectAndDiversify(ranked, s.cfg.BatchSize), nil
		},
	)
	if err != nil {
		return entity.HomeFeedPage{}, err
	}

	out := make([]entity.RecommendedTrackItem, 0, len(items))
	impressions := make([]repository.RecommendationImpressionRow, 0, len(items))
	for _, it := range items {
		if it.Track == nil {
			continue
		}
		idCopy := it.ID
		impressions = append(impressions, repository.RecommendationImpressionRow{
			TrackID:     it.Track.ID,
			BatchItemID: &idCopy,
		})
		out = append(out, entity.RecommendedTrackItem{
			Track:               *it.Track,
			RecommendationScore: it.RecommendationScore,
			Source:              it.Source,
			Position:            it.Position,
		})
	}

	if len(impressions) > 0 && s.analytics != nil {
		_ = s.analytics.RecordImpressions(ctx, user.ID, impressions, "home_feed")
	}

	nextCursor := ""
	if hasMore && len(items) > 0 {
		nextCursor = encodeBatchCursor(activeBatchID, items[len(items)-1].Position)
	}

	return entity.HomeFeedPage{
		Tracks:     out,
		NextCursor: nextCursor,
		HasMore:    hasMore,
		BatchID:    activeBatchID,
	}, nil
}

func (s *RecommendationEngineService) ExpireOldBatches(ctx context.Context) (int64, error) {
	return s.batches.ExpireOldBatches(ctx, date.Now(ctx))
}

func encodeBatchCursor(batchID int64, position int) string {
	raw := fmt.Sprintf("b%d:p%d", batchID, position)
	return base64.RawURLEncoding.EncodeToString([]byte(raw))
}

func decodeBatchCursor(cursor string) (batchID int64, position int, err error) {
	trimmed := strings.TrimSpace(cursor)
	if trimmed == "" {
		return 0, 0, nil
	}
	decoded, err := base64.RawURLEncoding.DecodeString(trimmed)
	if err != nil {
		return 0, 0, err
	}
	parts := strings.Split(string(decoded), ":")
	if len(parts) != 2 || !strings.HasPrefix(parts[0], "b") || !strings.HasPrefix(parts[1], "p") {
		return 0, 0, fmt.Errorf("malformed cursor")
	}
	b, err := strconv.ParseInt(strings.TrimPrefix(parts[0], "b"), 10, 64)
	if err != nil || b <= 0 {
		return 0, 0, fmt.Errorf("invalid batch id")
	}
	p, err := strconv.Atoi(strings.TrimPrefix(parts[1], "p"))
	if err != nil || p < 0 {
		return 0, 0, fmt.Errorf("invalid position")
	}
	return b, p, nil
}
