package service

import (
	"strings"

	"app/entity"
	"app/repository"
)

type DiversityService struct {
	cfg entity.RecommendationConfig
}

func NewDiversityService(cfg entity.RecommendationConfig) *DiversityService {
	return &DiversityService{cfg: cfg}
}

// SelectAndDiversify builds an ordered batch up to targetSize while reserving DiscoveryFraction
// (~15%) for discovery tracks and enforcing per-artist & per-genre diversity caps.
func (s *DiversityService) SelectAndDiversify(ranked []RankedCandidate, targetSize int) []repository.GeneratedCandidateItem {
	if len(ranked) == 0 || targetSize <= 0 {
		return nil
	}
	if targetSize > len(ranked) {
		targetSize = len(ranked)
	}

	discoveryTarget := max(0, int(float64(targetSize)*s.cfg.DiscoveryFraction+0.5))
	if discoveryTarget == 0 && s.cfg.DiscoveryFraction > 0 && targetSize >= 7 {
		discoveryTarget = 1
	}

	discoveryPool := make([]RankedCandidate, 0)
	corePool := make([]RankedCandidate, 0)
	for _, rc := range ranked {
		if rc.IsDiscovery {
			discoveryPool = append(discoveryPool, rc)
		} else {
			corePool = append(corePool, rc)
		}
	}

	selected := make([]RankedCandidate, 0, targetSize)
	usedTrackIDs := make(map[int64]struct{}, targetSize)
	artistCounts := make(map[string]int)
	genreCounts := make(map[string]int)

	tryPickNext := func(pool []RankedCandidate, enforceCaps bool, forceDiscovery bool) (RankedCandidate, bool) {
		for _, rc := range pool {
			tid := rc.Candidate.Track.ID
			if _, used := usedTrackIDs[tid]; used {
				continue
			}
			aKey := strings.ToLower(strings.TrimSpace(rc.Candidate.Track.Artist))
			gKey := strings.ToLower(strings.TrimSpace(rc.Candidate.Track.Genre))
			if enforceCaps {
				if s.cfg.MaxArtistPerFeed > 0 && artistCounts[aKey] >= s.cfg.MaxArtistPerFeed {
					continue
				}
				if s.cfg.MaxGenrePerFeed > 0 && genreCounts[gKey] >= s.cfg.MaxGenrePerFeed {
					continue
				}
				if len(selected) > 0 {
					lastArtist := strings.ToLower(strings.TrimSpace(selected[len(selected)-1].Candidate.Track.Artist))
					if aKey != "" && aKey == lastArtist && len(pool) > 2 {
						continue
					}
				}
			}
			if forceDiscovery {
				rc.PrimarySource = "discovery"
			}
			usedTrackIDs[tid] = struct{}{}
			if aKey != "" {
				artistCounts[aKey]++
			}
			if gKey != "" {
				genreCounts[gKey]++
			}
			return rc, true
		}
		return RankedCandidate{}, false
	}

	// Interleave controlled discovery slots evenly across the batch (~1 every 7 items at 15%).
	discoveryStride := 7
	if discoveryTarget > 0 {
		discoveryStride = max(2, targetSize/discoveryTarget)
	}

	discoveryPicked := 0
	for slot := 0; len(selected) < targetSize; slot++ {
		picked := false
		shouldDiscover := discoveryTarget > 0 && discoveryPicked < discoveryTarget && len(discoveryPool) > 0 && (slot+1)%discoveryStride == 0
		if shouldDiscover {
			if rc, ok := tryPickNext(discoveryPool, true, true); ok {
				selected = append(selected, rc)
				discoveryPicked++
				picked = true
			}
		}

		if !picked {
			if rc, ok := tryPickNext(corePool, true, false); ok {
				selected = append(selected, rc)
				picked = true
			} else if rc, ok := tryPickNext(discoveryPool, true, true); ok {
				selected = append(selected, rc)
				discoveryPicked++
				picked = true
			}
		}

		if !picked {
			break
		}
	}

	// If strict artist/genre caps prevented filling the requested batch size on a smaller catalog, fill remaining slots cleanly.
	for _, rc := range ranked {
		if len(selected) >= targetSize {
			break
		}
		if _, used := usedTrackIDs[rc.Candidate.Track.ID]; used {
			continue
		}
		usedTrackIDs[rc.Candidate.Track.ID] = struct{}{}
		selected = append(selected, rc)
	}

	out := make([]repository.GeneratedCandidateItem, len(selected))
	for i, rc := range selected {
		out[i] = repository.GeneratedCandidateItem{
			TrackID: rc.Candidate.Track.ID,
			Score:   rc.FinalScore,
			Source:  rc.PrimarySource,
		}
	}
	return out
}
