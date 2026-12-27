package service

import (
	"context"
	"strings"

	"go.laravel.com/date"

	"app/entity"
	"app/models"
	"app/repository"
)

type TrackCandidate struct {
	Track             models.Track
	HasContentScore   bool
	ContentScore      float64
	HasCollabScore    bool
	CollabScore       float64
	IsPublicEditorial bool
	SkipCount         int
	IsRecentlyPlayed  bool
	IsRecentlyServed  bool
}

type CandidateContext struct {
	Profile           entity.TasteProfile
	GenreScores       map[string]float64
	ArtistScores      map[string]float64
	OnboardingGenres  map[string]struct{}
	Candidates        []TrackCandidate
	MaxTrackPlayCount int64
}

type CandidateGeneratorService struct {
	tracks       *repository.TrackRepository
	playlists    *repository.PlaylistRepository
	listening    *repository.ListeningRepository
	similarities *repository.SimilarityRepository
	collab       *CollaborativeFilterService
	taste        *UserTasteService
	cfg          entity.RecommendationConfig
}

func NewCandidateGeneratorService(
	tracks *repository.TrackRepository,
	playlists *repository.PlaylistRepository,
	listening *repository.ListeningRepository,
	similarities *repository.SimilarityRepository,
	collab *CollaborativeFilterService,
	taste *UserTasteService,
	cfg entity.RecommendationConfig,
) *CandidateGeneratorService {
	return &CandidateGeneratorService{
		tracks:       tracks,
		playlists:    playlists,
		listening:    listening,
		similarities: similarities,
		collab:       collab,
		taste:        taste,
		cfg:          cfg,
	}
}

func (s *CandidateGeneratorService) GenerateForUser(
	ctx context.Context,
	user *models.User,
	recentlyServed map[int64]struct{},
) (CandidateContext, error) {
	now := date.Now(ctx)
	profile, err := s.taste.GetTasteProfile(ctx, user)
	if err != nil {
		return CandidateContext{}, err
	}

	publishedTracks, err := s.tracks.ListPublished(ctx)
	if err != nil {
		return CandidateContext{}, err
	}

	interactions, err := s.listening.ListUserInteractions(ctx, user.ID)
	if err != nil {
		return CandidateContext{}, err
	}

	recentHistories, err := s.listening.ListRecentHistoriesForUser(ctx, user.ID, now.Add(-s.cfg.RecentExclusionWindow), 200)
	if err != nil {
		return CandidateContext{}, err
	}

	publicPlaylists, err := s.playlists.PublicCatalog(ctx)
	if err != nil {
		return CandidateContext{}, err
	}

	publicTrackSet := make(map[int64]struct{})
	for _, pl := range publicPlaylists {
		for _, pt := range pl.Tracks {
			publicTrackSet[pt.ID] = struct{}{}
		}
	}

	recentlyPlayed := make(map[int64]struct{}, len(recentHistories))
	for _, h := range recentHistories {
		recentlyPlayed[h.TrackID] = struct{}{}
	}

	interactionByTrack := make(map[int64]models.UserTrackInteraction, len(interactions))
	seedIDs := make([]int64, 0, len(profile.TopTracks)+len(interactions))
	seedSeen := make(map[int64]struct{})
	for _, t := range profile.TopTracks {
		if _, ok := seedSeen[t.ID]; !ok {
			seedSeen[t.ID] = struct{}{}
			seedIDs = append(seedIDs, t.ID)
		}
	}
	for _, item := range interactions {
		interactionByTrack[item.TrackID] = item
		if item.LastPlayedAt != nil && item.LastPlayedAt.After(now.Add(-s.cfg.RecentExclusionWindow)) {
			recentlyPlayed[item.TrackID] = struct{}{}
		}
		if (item.IsLiked || item.IsSaved || item.PlaylistAddCount > 0) && len(seedIDs) < 25 {
			if _, ok := seedSeen[item.TrackID]; !ok {
				seedSeen[item.TrackID] = struct{}{}
				seedIDs = append(seedIDs, item.TrackID)
			}
		}
	}

	contentScores := make(map[int64]float64)
	if len(seedIDs) > 0 {
		simRows, sErr := s.similarities.ListTopForSeedTracks(ctx, seedIDs, s.cfg.MinSimilarityThreshold, 250)
		if sErr == nil {
			for _, row := range simRows {
				if cur, ok := contentScores[row.SimilarTrackID]; !ok || row.SimilarityScore > cur {
					contentScores[row.SimilarTrackID] = row.SimilarityScore
				}
			}
		}
	}

	collabScores := make(map[int64]float64)
	if len(seedIDs) > 0 {
		if cMap, cErr := s.collab.RelatedScoresForSeeds(ctx, seedIDs, 250); cErr == nil {
			collabScores = cMap
		}
	}

	genreScores := make(map[string]float64, len(profile.TopGenres))
	for _, g := range profile.TopGenres {
		genreScores[strings.ToLower(strings.TrimSpace(g.Genre))] = g.NormalizedScore
	}
	artistScores := make(map[string]float64, len(profile.TopArtists))
	for _, a := range profile.TopArtists {
		artistScores[strings.ToLower(strings.TrimSpace(a.Artist))] = a.NormalizedScore
	}
	onboarding := make(map[string]struct{}, len(profile.OnboardingGenres))
	for _, g := range profile.OnboardingGenres {
		onboarding[strings.ToLower(strings.TrimSpace(g))] = struct{}{}
	}

	var maxPlays int64 = 1
	for _, t := range publishedTracks {
		if t.PlayCount > maxPlays {
			maxPlays = t.PlayCount
		}
	}

	// Build candidate pool with tiered fallback so small catalogs still return usable items without skipping strict filters when rich.
	tierStrict := make([]TrackCandidate, 0, len(publishedTracks))
	tierNoSession := make([]TrackCandidate, 0, len(publishedTracks))
	tierRelaxedRecent := make([]TrackCandidate, 0, len(publishedTracks))

	for _, track := range publishedTracks {
		item := interactionByTrack[track.ID]
		skipCount := item.SkipCount
		if item.IsLiked || item.IsSaved {
			skipCount = 0
		}

		_, isRecent := recentlyPlayed[track.ID]
		_, isServed := recentlyServed[track.ID]
		_, isPublic := publicTrackSet[track.ID]
		cScore, hasContent := contentScores[track.ID]
		colScore, hasCollab := collabScores[track.ID]

		cand := TrackCandidate{
			Track:             track,
			HasContentScore:   hasContent,
			ContentScore:      cScore,
			HasCollabScore:    hasCollab,
			CollabScore:       colScore,
			IsPublicEditorial: isPublic,
			SkipCount:         skipCount,
			IsRecentlyPlayed:  isRecent,
			IsRecentlyServed:  isServed,
		}

		isRepeatedlySkipped := skipCount >= s.cfg.SkipPenaltyThreshold
		if !isRepeatedlySkipped && !isRecent && !isServed {
			tierStrict = append(tierStrict, cand)
		} else if !isRepeatedlySkipped && !isRecent {
			tierNoSession = append(tierNoSession, cand)
		} else if !isRepeatedlySkipped {
			tierRelaxedRecent = append(tierRelaxedRecent, cand)
		}
	}

	candidates := tierStrict
	if len(candidates) < s.cfg.DefaultPageSize {
		candidates = append(candidates, tierNoSession...)
	}
	if len(candidates) < s.cfg.DefaultPageSize {
		candidates = append(candidates, tierRelaxedRecent...)
	}

	return CandidateContext{
		Profile:           profile,
		GenreScores:       genreScores,
		ArtistScores:      artistScores,
		OnboardingGenres:  onboarding,
		Candidates:        candidates,
		MaxTrackPlayCount: maxPlays,
	}, nil
}
