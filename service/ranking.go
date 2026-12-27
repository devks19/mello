package service

import (
	"sort"
	"strings"
	"time"

	"app/entity"
)

type RankedCandidate struct {
	Candidate     TrackCandidate
	FinalScore    float64
	PrimarySource string
	IsDiscovery   bool
}

type RecommendationRankingService struct {
	cfg entity.RecommendationConfig
}

func NewRecommendationRankingService(cfg entity.RecommendationConfig) *RecommendationRankingService {
	return &RecommendationRankingService{cfg: cfg}
}

func (s *RecommendationRankingService) Rank(cctx CandidateContext, now time.Time) []RankedCandidate {
	w := s.cfg.RankingWeights
	ranked := make([]RankedCandidate, 0, len(cctx.Candidates))

	for _, cand := range cctx.Candidates {
		gKey := strings.ToLower(strings.TrimSpace(cand.Track.Genre))
		aKey := strings.ToLower(strings.TrimSpace(cand.Track.Artist))

		genrePref, hasGenrePref := cctx.GenreScores[gKey]
		artistPref, hasArtistPref := cctx.ArtistScores[aKey]
		_, matchesOnboarding := cctx.OnboardingGenres[gKey]

		hasUserPref := false
		userPref := 0.0
		switch {
		case hasGenrePref && hasArtistPref:
			hasUserPref = true
			userPref = 0.6*genrePref + 0.4*artistPref
		case hasGenrePref:
			hasUserPref = true
			userPref = genrePref
		case hasArtistPref:
			hasUserPref = true
			userPref = artistPref
		case matchesOnboarding:
			hasUserPref = true
			userPref = 0.85
		}

		// Compute base hybrid recommendation score using dynamic weight redistribution when a component is missing.
		totalWeight := 0.0
		weightedSum := 0.0
		primarySource := "personalized"

		if hasUserPref {
			totalWeight += w.UserPreference
			weightedSum += w.UserPreference * min(1.0, max(0.0, userPref))
		}
		if cand.HasContentScore {
			totalWeight += w.ContentSim
			weightedSum += w.ContentSim * min(1.0, max(0.0, cand.ContentScore))
		}
		if cand.HasCollabScore {
			totalWeight += w.Collaborative
			weightedSum += w.Collaborative * min(1.0, max(0.0, cand.CollabScore))
		}

		baseScore := 0.0
		if totalWeight > 0 {
			baseScore = weightedSum / totalWeight
		}

		// Choose primary explanation source.
		switch {
		case cand.HasCollabScore && (!hasUserPref || cand.CollabScore >= userPref) && (!cand.HasContentScore || cand.CollabScore >= cand.ContentScore):
			primarySource = "collaborative"
		case cand.HasContentScore && (!hasUserPref || cand.ContentScore > userPref):
			primarySource = "content"
		case !hasUserPref && !cand.HasContentScore && !cand.HasCollabScore:
			primarySource = "trending"
		}

		// Ranking adjustments: favourite artists, freshness, popularity/cold-start, editorial, skips/recency.
		popularity := float64(cand.Track.PlayCount) / float64(max(1, cctx.MaxTrackPlayCount))
		releaseRef := cand.Track.CreatedAt
		if cand.Track.ReleasedAt != nil {
			releaseRef = *cand.Track.ReleasedAt
		}
		ageDays := max(0.0, now.Sub(releaseRef).Hours()/24.0)
		freshness := 0.0
		if s.cfg.RecentReleaseBoostDays > 0 && ageDays <= s.cfg.RecentReleaseBoostDays {
			freshness = 1.0 - (ageDays / s.cfg.RecentReleaseBoostDays)
		}

		if cctx.Profile.IsColdStart || totalWeight == 0 {
			// New user / fallback popularity + recency + editorial + onboarding blend.
			onboardingBoost := 0.0
			if matchesOnboarding {
				onboardingBoost = 0.45
			}
			editorialBoost := 0.0
			if cand.IsPublicEditorial {
				editorialBoost = 0.15
			}
			baseScore = min(1.0, onboardingBoost+0.30*popularity+0.15*freshness+editorialBoost)
			if matchesOnboarding {
				primarySource = "onboarding"
			}
		} else {
			// Favourite artist boost + freshness + modest trending lift.
			if artistPref >= 0.5 {
				baseScore += 0.08 * artistPref
			}
			baseScore += 0.06 * freshness
			baseScore += 0.04 * popularity
			if cand.IsPublicEditorial {
				baseScore += 0.02
			}
		}

		if cand.SkipCount > 0 {
			baseScore -= min(0.35, 0.12*float64(cand.SkipCount))
		}
		if cand.IsRecentlyPlayed {
			baseScore -= 0.15
		}
		if cand.IsRecentlyServed {
			baseScore -= 0.25
		}

		isDiscovery := !hasArtistPref && !hasGenrePref && !matchesOnboarding &&
			(cand.HasCollabScore || popularity >= 0.2 || cand.IsPublicEditorial || freshness > 0.2)

		ranked = append(ranked, RankedCandidate{
			Candidate:     cand,
			FinalScore:    max(0.0001, baseScore),
			PrimarySource: primarySource,
			IsDiscovery:   isDiscovery,
		})
	}

	// Deterministic ordering: descending score, tie-broken by Track ID ascending.
	sort.Slice(ranked, func(i, j int) bool {
		if ranked[i].FinalScore != ranked[j].FinalScore {
			return ranked[i].FinalScore > ranked[j].FinalScore
		}
		return ranked[i].Candidate.Track.ID < ranked[j].Candidate.Track.ID
	})

	return ranked
}
