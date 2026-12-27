package entity

import "time"

type SimilarityWeights struct {
	Genre    float64
	Tags     float64
	Artist   float64
	Language float64
	Mood     float64
	BPM      float64
}

type RankingWeights struct {
	UserPreference float64
	ContentSim     float64
	Collaborative  float64
}

type InteractionWeights struct {
	CompleteHigh float64 // >= 90%
	CompleteMid  float64 // 50-89%
	CompleteLow  float64 // 20-49%
	Liked        float64
	Saved        float64
	PlaylistAdd  float64
	Skipped      float64 // < 10%
	RepeatBonus  float64
}

type RecommendationConfig struct {
	SimilarityWeights      SimilarityWeights
	RankingWeights         RankingWeights
	InteractionWeights     InteractionWeights
	DecayLambda            float64
	MinCollaborativeUsers  int
	MinSimilarityThreshold float64
	BatchSize              int
	DefaultPageSize        int
	MaxPageSize            int
	RecentExclusionWindow  time.Duration
	BatchExpiration        time.Duration
	DiscoveryFraction      float64
	MaxArtistPerFeed       int
	MaxGenrePerFeed        int
	CacheTTL               time.Duration
	HistoryRetention       time.Duration
	RecentReleaseBoostDays float64
	SkipPenaltyThreshold   int
	HistoryWindowDays      int
}

func DefaultRecommendationConfig() RecommendationConfig {
	return RecommendationConfig{
		SimilarityWeights: SimilarityWeights{
			Genre:    0.30,
			Tags:     0.25,
			Artist:   0.20,
			Language: 0.10,
			Mood:     0.10,
			BPM:      0.05,
		},
		RankingWeights: RankingWeights{
			UserPreference: 0.40,
			ContentSim:     0.35,
			Collaborative:  0.25,
		},
		InteractionWeights: InteractionWeights{
			CompleteHigh: 5.0,
			CompleteMid:  3.0,
			CompleteLow:  1.0,
			Liked:        8.0,
			Saved:        6.0,
			PlaylistAdd:  5.0,
			Skipped:      -5.0,
			RepeatBonus:  2.0,
		},
		DecayLambda:            0.05,
		MinCollaborativeUsers:  2,
		MinSimilarityThreshold: 0.15,
		BatchSize:              100,
		DefaultPageSize:        20,
		MaxPageSize:            50,
		RecentExclusionWindow:  4 * time.Hour,
		BatchExpiration:        6 * time.Hour,
		DiscoveryFraction:      0.15,
		MaxArtistPerFeed:       4,
		MaxGenrePerFeed:        8,
		CacheTTL:               15 * time.Minute,
		HistoryRetention:       180 * 24 * time.Hour,
		RecentReleaseBoostDays: 30,
		SkipPenaltyThreshold:   2,
		HistoryWindowDays:      90,
	}
}
