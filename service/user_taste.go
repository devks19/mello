package service

import (
	"context"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/cache"
	"go.laravel.com/date"

	"app/entity"
	"app/models"
	"app/repository"
)

type UserTasteService struct {
	taste     *repository.TasteRepository
	listening *repository.ListeningRepository
	cfg       entity.RecommendationConfig
}

func NewUserTasteService(
	taste *repository.TasteRepository,
	listening *repository.ListeningRepository,
	cfg entity.RecommendationConfig,
) *UserTasteService {
	return &UserTasteService{
		taste:     taste,
		listening: listening,
		cfg:       cfg,
	}
}

func (s *UserTasteService) RecalculateUserPreferences(ctx context.Context, userID int64) error {
	now := date.Now(ctx)
	since := now.Add(-time.Duration(s.cfg.HistoryWindowDays) * 24 * time.Hour)

	histories, err := s.listening.ListAllHistoriesForUser(ctx, userID, since)
	if err != nil {
		return err
	}

	type agg struct {
		raw       float64
		decayed   float64
		count     int
		lastEvent *time.Time
	}

	genreAgg := make(map[string]*agg)
	artistAgg := make(map[string]*agg)

	for _, h := range histories {
		if h.Track == nil {
			continue
		}
		ageDays := max(0, now.Sub(h.EventAt).Hours()/24.0)
		decayed := h.InteractionScore * math.Exp(-s.cfg.DecayLambda*ageDays)

		if g := strings.TrimSpace(h.Track.Genre); g != "" {
			cur, ok := genreAgg[g]
			if !ok {
				cur = &agg{}
				genreAgg[g] = cur
			}
			cur.raw += h.InteractionScore
			cur.decayed += decayed
			cur.count++
			t := h.EventAt
			if cur.lastEvent == nil || t.After(*cur.lastEvent) {
				cur.lastEvent = &t
			}
		}

		if a := strings.TrimSpace(h.Track.Artist); a != "" {
			cur, ok := artistAgg[a]
			if !ok {
				cur = &agg{}
				artistAgg[a] = cur
			}
			cur.raw += h.InteractionScore
			cur.decayed += decayed
			cur.count++
			t := h.EventAt
			if cur.lastEvent == nil || t.After(*cur.lastEvent) {
				cur.lastEvent = &t
			}
		}
	}

	maxGenre := 0.0
	for _, g := range genreAgg {
		if g.decayed > maxGenre {
			maxGenre = g.decayed
		}
	}

	genreModels := make([]models.UserGenrePreference, 0, len(genreAgg))
	for name, stats := range genreAgg {
		norm := 0.0
		if maxGenre > 0 && stats.decayed > 0 {
			norm = min(1.0, max(0.0, stats.decayed/maxGenre))
		}
		genreModels = append(genreModels, models.UserGenrePreference{
			UserID:           userID,
			Genre:            name,
			RawScore:         stats.raw,
			DecayedScore:     stats.decayed,
			NormalizedScore:  norm,
			InteractionCount: stats.count,
			LastInteractedAt: stats.lastEvent,
		})
	}

	maxArtist := 0.0
	for _, a := range artistAgg {
		if a.decayed > maxArtist {
			maxArtist = a.decayed
		}
	}

	artistModels := make([]models.UserArtistPreference, 0, len(artistAgg))
	for name, stats := range artistAgg {
		norm := 0.0
		if maxArtist > 0 && stats.decayed > 0 {
			norm = min(1.0, max(0.0, stats.decayed/maxArtist))
		}
		artistModels = append(artistModels, models.UserArtistPreference{
			UserID:           userID,
			Artist:           name,
			RawScore:         stats.raw,
			DecayedScore:     stats.decayed,
			NormalizedScore:  norm,
			InteractionCount: stats.count,
			LastInteractedAt: stats.lastEvent,
		})
	}

	sort.Slice(genreModels, func(i, j int) bool { return genreModels[i].Genre < genreModels[j].Genre })
	sort.Slice(artistModels, func(i, j int) bool { return artistModels[i].Artist < artistModels[j].Artist })

	if err := s.taste.ReplaceUserPreferences(ctx, userID, genreModels, artistModels); err != nil {
		return err
	}

	s.InvalidateTasteCache(ctx, userID)
	return nil
}

func (s *UserTasteService) RecalculateAllUsers(ctx context.Context) (int, error) {
	since := date.Now(ctx).Add(-time.Duration(s.cfg.HistoryWindowDays) * 24 * time.Hour)
	userIDs, err := s.listening.ListUserIDsWithHistory(ctx, since)
	if err != nil {
		return 0, err
	}
	for _, uid := range userIDs {
		if err := s.RecalculateUserPreferences(ctx, uid); err != nil {
			return 0, err
		}
	}
	return len(userIDs), nil
}

func (s *UserTasteService) GetTasteProfile(ctx context.Context, user *models.User) (entity.TasteProfile, error) {
	cacheKey := s.tasteCacheKey(user.ID)
	if cached, ok, err := cache.Get[entity.TasteProfile](ctx, cacheKey); err == nil && ok {
		return cached, nil
	}

	genres, err := s.taste.ListGenrePreferences(ctx, user.ID)
	if err != nil {
		return entity.TasteProfile{}, err
	}
	artists, err := s.taste.ListArtistPreferences(ctx, user.ID)
	if err != nil {
		return entity.TasteProfile{}, err
	}

	interactions, err := s.listening.ListUserInteractions(ctx, user.ID)
	if err != nil {
		return entity.TasteProfile{}, err
	}

	likedCount := 0
	savedCount := 0
	likedUUIDs := make([]string, 0)
	savedUUIDs := make([]string, 0)
	totalPlays := 0
	for _, item := range interactions {
		if item.IsLiked {
			likedCount++
			if item.Track != nil && item.Track.UUID != uuid.Nil() {
				likedUUIDs = append(likedUUIDs, item.Track.UUID.String())
			}
		}
		if item.IsSaved {
			savedCount++
			if item.Track != nil && item.Track.UUID != uuid.Nil() {
				savedUUIDs = append(savedUUIDs, item.Track.UUID.String())
			}
		}
		totalPlays += item.PlayCount
	}

	since := date.Now(ctx).Add(-time.Duration(s.cfg.HistoryWindowDays) * 24 * time.Hour)
	topTracks, err := s.taste.TopTracksForUser(ctx, user.ID, since, 10)
	if err != nil {
		return entity.TasteProfile{}, err
	}

	topGenres := make([]entity.GenrePreferenceSummary, 0, len(genres))
	for _, g := range genres {
		topGenres = append(topGenres, entity.GenrePreferenceSummary{
			Genre:            g.Genre,
			DecayedScore:     g.DecayedScore,
			NormalizedScore:  g.NormalizedScore,
			InteractionCount: g.InteractionCount,
		})
	}

	topArtists := make([]entity.ArtistPreferenceSummary, 0, len(artists))
	for _, a := range artists {
		topArtists = append(topArtists, entity.ArtistPreferenceSummary{
			Artist:           a.Artist,
			DecayedScore:     a.DecayedScore,
			NormalizedScore:  a.NormalizedScore,
			InteractionCount: a.InteractionCount,
		})
	}

	isColdStart := len(topGenres) == 0 && len(topArtists) == 0 && likedCount == 0 && savedCount == 0 && totalPlays == 0

	profile := entity.TasteProfile{
		UserID:           user.ID,
		OnboardingGenres: append([]string{}, user.OnboardingGenres.V...),
		TopGenres:        topGenres,
		TopArtists:       topArtists,
		TopTracks:        topTracks,
		LikedTracksCount: likedCount,
		SavedTracksCount: savedCount,
		LikedTrackUUIDs:  likedUUIDs,
		SavedTrackUUIDs:  savedUUIDs,
		TotalPlays:       totalPlays,
		IsColdStart:      isColdStart,
	}

	_ = cache.Put(ctx, cacheKey, profile, s.cfg.CacheTTL)
	return profile, nil
}

func (s *UserTasteService) UpdateOnboardingGenres(ctx context.Context, user *models.User, rawGenres []string) ([]string, error) {
	seen := make(map[string]struct{}, len(rawGenres))
	cleaned := make([]string, 0, len(rawGenres))
	for _, g := range rawGenres {
		trimmed := strings.TrimSpace(g)
		if trimmed == "" {
			continue
		}
		lower := strings.ToLower(trimmed)
		if _, dup := seen[lower]; dup {
			continue
		}
		seen[lower] = struct{}{}
		cleaned = append(cleaned, trimmed)
	}

	if err := s.taste.UpdateUserOnboardingGenres(ctx, user, cleaned); err != nil {
		return nil, err
	}
	s.InvalidateTasteCache(ctx, user.ID)
	return cleaned, nil
}

func (s *UserTasteService) InvalidateTasteCache(ctx context.Context, userID int64) {
	_ = cache.Forget(ctx, s.tasteCacheKey(userID))
}

func (s *UserTasteService) tasteCacheKey(userID int64) string {
	return fmt.Sprintf("user_taste_profile:%d", userID)
}
