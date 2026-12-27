package service

import (
	"context"
	"encoding/base64"
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"

	"go.laravel.com/cache"

	"app/entity"
	"app/models"
	"app/repository"
)

type ContentSimilarityService struct {
	tracks       *repository.TrackRepository
	similarities *repository.SimilarityRepository
	taste        *UserTasteService
	cfg          entity.RecommendationConfig
}

func NewContentSimilarityService(
	tracks *repository.TrackRepository,
	similarities *repository.SimilarityRepository,
	taste *UserTasteService,
	cfg entity.RecommendationConfig,
) *ContentSimilarityService {
	return &ContentSimilarityService{
		tracks:       tracks,
		similarities: similarities,
		taste:        taste,
		cfg:          cfg,
	}
}

type PairwiseSimilarityBreakdown struct {
	GenreScore      float64
	TagScore        float64
	ArtistScore     float64
	LanguageScore   float64
	MoodScore       float64
	BPMScore        float64
	SimilarityScore float64
}

// ComputePairwiseScore calculates normalized metadata similarity between two tracks,
// dynamically normalizing active weights whenever an attribute is missing on either track.
func (s *ContentSimilarityService) ComputePairwiseScore(a, b models.Track) PairwiseSimilarityBreakdown {
	w := s.cfg.SimilarityWeights
	totalWeight := 0.0
	weightedSum := 0.0
	var out PairwiseSimilarityBreakdown

	if gA, gB := strings.TrimSpace(a.Genre), strings.TrimSpace(b.Genre); gA != "" && gB != "" {
		if strings.EqualFold(gA, gB) {
			out.GenreScore = 1.0
		}
		totalWeight += w.Genre
		weightedSum += w.Genre * out.GenreScore
	}

	if len(a.Tags.V) > 0 && len(b.Tags.V) > 0 {
		out.TagScore = JaccardSimilarity(a.Tags.V, b.Tags.V)
		totalWeight += w.Tags
		weightedSum += w.Tags * out.TagScore
	}

	if arA, arB := strings.TrimSpace(a.Artist), strings.TrimSpace(b.Artist); arA != "" && arB != "" {
		if strings.EqualFold(arA, arB) {
			out.ArtistScore = 1.0
		}
		totalWeight += w.Artist
		weightedSum += w.Artist * out.ArtistScore
	}

	if lA, lB := strings.TrimSpace(a.Language), strings.TrimSpace(b.Language); lA != "" && lB != "" {
		if strings.EqualFold(lA, lB) {
			out.LanguageScore = 1.0
		}
		totalWeight += w.Language
		weightedSum += w.Language * out.LanguageScore
	}

	if mA, mB := strings.TrimSpace(a.Mood), strings.TrimSpace(b.Mood); mA != "" && mB != "" {
		if strings.EqualFold(mA, mB) {
			out.MoodScore = 1.0
		}
		totalWeight += w.Mood
		weightedSum += w.Mood * out.MoodScore
	}

	if a.BPM > 0 && b.BPM > 0 {
		diff := math.Abs(float64(a.BPM - b.BPM))
		out.BPMScore = max(0.0, 1.0-(diff/60.0))
		totalWeight += w.BPM
		weightedSum += w.BPM * out.BPMScore
	}

	if totalWeight > 0 {
		out.SimilarityScore = min(1.0, max(0.0, weightedSum/totalWeight))
	}

	return out
}

func JaccardSimilarity(a, b []string) float64 {
	setA := make(map[string]struct{}, len(a))
	for _, t := range a {
		if norm := strings.ToLower(strings.TrimSpace(t)); norm != "" {
			setA[norm] = struct{}{}
		}
	}
	setB := make(map[string]struct{}, len(b))
	for _, t := range b {
		if norm := strings.ToLower(strings.TrimSpace(t)); norm != "" {
			setB[norm] = struct{}{}
		}
	}
	if len(setA) == 0 || len(setB) == 0 {
		return 0
	}

	intersection := 0
	union := len(setA)
	for item := range setB {
		if _, ok := setA[item]; ok {
			intersection++
		} else {
			union++
		}
	}
	if union == 0 {
		return 0
	}
	return float64(intersection) / float64(union)
}

func (s *ContentSimilarityService) RecalculateForTrack(ctx context.Context, trackID int64) error {
	target, err := s.tracks.FindByID(ctx, trackID)
	if err != nil {
		return err
	}

	allTracks, err := s.tracks.ListAllOrdered(ctx)
	if err != nil {
		return err
	}

	pairs := make([]models.TrackSimilarity, 0, len(allTracks))
	for _, other := range allTracks {
		if other.ID == target.ID {
			continue
		}
		score := s.ComputePairwiseScore(target, other)
		if score.SimilarityScore <= 0 {
			continue
		}
		pairs = append(pairs, models.TrackSimilarity{
			TrackID:         target.ID,
			SimilarTrackID:  other.ID,
			GenreScore:      score.GenreScore,
			TagScore:        score.TagScore,
			ArtistScore:     score.ArtistScore,
			LanguageScore:   score.LanguageScore,
			MoodScore:       score.MoodScore,
			BPMScore:        score.BPMScore,
			SimilarityScore: score.SimilarityScore,
		})
	}

	if err := s.similarities.ReplaceAllPairsForTrack(ctx, target.ID, pairs); err != nil {
		return err
	}

	s.InvalidateTrackSimilarityCache(ctx, target.UUID.String())
	for _, other := range allTracks {
		if other.ID != target.ID {
			s.InvalidateTrackSimilarityCache(ctx, other.UUID.String())
		}
	}
	return nil
}

func (s *ContentSimilarityService) RecalculateAll(ctx context.Context) error {
	allTracks, err := s.tracks.ListAllOrdered(ctx)
	if err != nil {
		return err
	}

	pairs := make([]models.TrackSimilarity, 0)
	for i := range len(allTracks) {
		for j := i + 1; j < len(allTracks); j++ {
			a, b := allTracks[i], allTracks[j]
			score := s.ComputePairwiseScore(a, b)
			if score.SimilarityScore <= 0 {
				continue
			}
			pairs = append(pairs, models.TrackSimilarity{
				TrackID:         a.ID,
				SimilarTrackID:  b.ID,
				GenreScore:      score.GenreScore,
				TagScore:        score.TagScore,
				ArtistScore:     score.ArtistScore,
				LanguageScore:   score.LanguageScore,
				MoodScore:       score.MoodScore,
				BPMScore:        score.BPMScore,
				SimilarityScore: score.SimilarityScore,
			})
		}
	}

	if err := s.similarities.UpsertPairs(ctx, pairs); err != nil {
		return err
	}
	for _, t := range allTracks {
		s.InvalidateTrackSimilarityCache(ctx, t.UUID.String())
	}
	return nil
}

func (s *ContentSimilarityService) GetSimilarTracks(
	ctx context.Context,
	track models.Track,
	user *models.User,
	cursor string,
	limit int,
) (entity.SimilarTracksPage, error) {
	if limit <= 0 {
		limit = s.cfg.DefaultPageSize
	}
	if limit > s.cfg.MaxPageSize {
		limit = s.cfg.MaxPageSize
	}

	// Non-personalized page queries are cached directly by track + cursor + limit.
	cacheKey := fmt.Sprintf("similar_tracks:%s:%s:%d", track.UUID.String(), cursor, limit)
	var basePage entity.SimilarTracksPage
	loadedFromCache := false
	if user == nil {
		if cached, ok, err := cache.Get[entity.SimilarTracksPage](ctx, cacheKey); err == nil && ok {
			return cached, nil
		}
	} else if cached, ok, err := cache.Get[entity.SimilarTracksPage](ctx, cacheKey); err == nil && ok {
		basePage = cached
		loadedFromCache = true
	}

	if !loadedFromCache {
		hasCursor, cursorScore, cursorID, err := decodeSimilarityCursor(cursor)
		if err != nil {
			return entity.SimilarTracksPage{}, entity.NewValidationError("cursor", "Invalid pagination cursor.")
		}

		rows, err := s.similarities.ListSimilar(ctx, track.ID, s.cfg.MinSimilarityThreshold, hasCursor, cursorScore, cursorID, limit+1)
		if err != nil {
			return entity.SimilarTracksPage{}, err
		}

		hasMore := len(rows) > limit
		if hasMore {
			rows = rows[:limit]
		}

		items := make([]entity.SimilarTrackItem, 0, len(rows))
		for _, row := range rows {
			if row.SimilarTrack == nil {
				continue
			}
			items = append(items, entity.SimilarTrackItem{
				Track:           *row.SimilarTrack,
				SimilarityScore: row.SimilarityScore,
				GenreScore:      row.GenreScore,
				TagScore:        row.TagScore,
				ArtistScore:     row.ArtistScore,
				LanguageScore:   row.LanguageScore,
				MoodScore:       row.MoodScore,
				BPMScore:        row.BPMScore,
			})
		}

		nextCursor := ""
		if hasMore && len(items) > 0 {
			last := items[len(items)-1]
			nextCursor = encodeSimilarityCursor(last.SimilarityScore, last.Track.ID)
		}

		basePage = entity.SimilarTracksPage{
			Tracks:     items,
			NextCursor: nextCursor,
			HasMore:    hasMore,
		}
		_ = cache.Put(ctx, cacheKey, basePage, s.cfg.CacheTTL)
	}

	if user != nil && len(basePage.Tracks) > 1 && s.taste != nil {
		profile, err := s.taste.GetTasteProfile(ctx, user)
		if err == nil && !profile.IsColdStart {
			genrePrefs := make(map[string]float64, len(profile.TopGenres))
			for _, g := range profile.TopGenres {
				genrePrefs[strings.ToLower(g.Genre)] = g.NormalizedScore
			}
			artistPrefs := make(map[string]float64, len(profile.TopArtists))
			for _, a := range profile.TopArtists {
				artistPrefs[strings.ToLower(a.Artist)] = a.NormalizedScore
			}

			reordered := append([]entity.SimilarTrackItem{}, basePage.Tracks...)
			sort.SliceStable(reordered, func(i, j int) bool {
				scoreI := 0.75*reordered[i].SimilarityScore + 0.25*max(
					genrePrefs[strings.ToLower(reordered[i].Track.Genre)],
					artistPrefs[strings.ToLower(reordered[i].Track.Artist)],
				)
				scoreJ := 0.75*reordered[j].SimilarityScore + 0.25*max(
					genrePrefs[strings.ToLower(reordered[j].Track.Genre)],
					artistPrefs[strings.ToLower(reordered[j].Track.Artist)],
				)
				if math.Abs(scoreI-scoreJ) > 1e-9 {
					return scoreI > scoreJ
				}
				return reordered[i].Track.ID < reordered[j].Track.ID
			})
			basePage.Tracks = reordered
		}
	}

	return basePage, nil
}

func (s *ContentSimilarityService) InvalidateTrackSimilarityCache(ctx context.Context, trackUUID string) {
	// Default initial page cache key without cursor (common hot read).
	for _, limit := range []int{s.cfg.DefaultPageSize, 10, 20, 50} {
		_ = cache.Forget(ctx, fmt.Sprintf("similar_tracks:%s::%d", trackUUID, limit))
	}
}

func encodeSimilarityCursor(score float64, trackID int64) string {
	raw := fmt.Sprintf("%.12f:%d", score, trackID)
	return base64.RawURLEncoding.EncodeToString([]byte(raw))
}

func decodeSimilarityCursor(cursor string) (has bool, score float64, trackID int64, err error) {
	trimmed := strings.TrimSpace(cursor)
	if trimmed == "" {
		return false, 0, 0, nil
	}
	decoded, err := base64.RawURLEncoding.DecodeString(trimmed)
	if err != nil {
		return false, 0, 0, err
	}
	parts := strings.SplitN(string(decoded), ":", 2)
	if len(parts) != 2 {
		return false, 0, 0, fmt.Errorf("invalid cursor")
	}
	s, err := strconv.ParseFloat(parts[0], 64)
	if err != nil {
		return false, 0, 0, err
	}
	id, err := strconv.ParseInt(parts[1], 10, 64)
	if err != nil {
		return false, 0, 0, err
	}
	return true, s, id, nil
}
