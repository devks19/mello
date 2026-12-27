package jobs

var All = []any{
	UpdateUserPreferences{},
	CalculateTrackSimilarity{},
	CalculateTrackCooccurrence{},
	GenerateRecommendationBatch{},
	ExpireRecommendationBatches{},
	RecalculateAllPreferences{},
	CleanupListeningHistory{},
}
