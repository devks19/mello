package service

import (
	"context"
	"math"
	"strings"
	"time"
	"uuid"

	"go.laravel.com/date"

	"app/entity"
	"app/models"
	"app/repository"
)

type PreferenceUpdater func(ctx context.Context, userID int64) error

type ListeningService struct {
	repo      *repository.ListeningRepository
	tracks    *repository.TrackRepository
	analytics *AnalyticsService
	cfg       entity.RecommendationConfig
	onUpdate  PreferenceUpdater
}

func NewListeningService(
	repo *repository.ListeningRepository,
	tracks *repository.TrackRepository,
	analytics *AnalyticsService,
	cfg entity.RecommendationConfig,
) *ListeningService {
	return &ListeningService{
		repo:      repo,
		tracks:    tracks,
		analytics: analytics,
		cfg:       cfg,
	}
}

func (s *ListeningService) SetPreferenceUpdater(fn PreferenceUpdater) {
	s.onUpdate = fn
}

func (s *ListeningService) DecayedScore(score float64, eventAt, now time.Time) float64 {
	ageDays := max(0, now.Sub(eventAt).Hours()/24.0)
	return score * math.Exp(-s.cfg.DecayLambda*ageDays)
}

func (s *ListeningService) ScorePlayback(completionPct float64, isSkipped, isRepeat bool) (float64, string) {
	w := s.cfg.InteractionWeights
	if isSkipped || completionPct < 10.0 {
		return w.Skipped, "skip"
	}

	score := 0.0
	eventType := "play"
	switch {
	case completionPct >= 90.0:
		score = w.CompleteHigh
		eventType = "complete"
	case completionPct >= 50.0:
		score = w.CompleteMid
		eventType = "play"
	case completionPct >= 20.0:
		score = w.CompleteLow
		eventType = "play"
	default:
		score = 0.0
		eventType = "play"
	}

	if isRepeat && completionPct >= 20.0 {
		score += w.RepeatBonus
		if eventType == "play" {
			eventType = "repeat"
		}
	}
	return score, eventType
}

func (s *ListeningService) RecordListeningEvent(ctx context.Context, user *models.User, track models.Track, input entity.ListeningEventInput) (models.ListeningHistory, error) {
	now := date.Now(ctx)
	startedAt := input.StartedAt
	if startedAt.IsZero() {
		startedAt = now
	}

	trackDur := input.TrackDurationSeconds
	if trackDur <= 0 {
		trackDur = float64(max(1, track.DurationSeconds))
	}

	listeningDur := max(0, input.ListeningDurationSeconds)
	if listeningDur > trackDur*2 {
		listeningDur = trackDur
	}

	completionPct := min(100.0, max(0.0, (listeningDur/trackDur)*100.0))
	isSkipped := completionPct < 10.0
	if input.Skipped != nil && *input.Skipped {
		isSkipped = true
	}

	sessionID := strings.TrimSpace(input.PlaybackSessionID)
	if sessionID == "" {
		sessionID = uuid.NewV7().String()
	}

	existing, _ := s.repo.FindOrInitInteraction(ctx, user.ID, track.ID)
	isRepeat := existing.PlayCount > 0 && completionPct >= 20.0

	score, derivedEventType := s.ScorePlayback(completionPct, isSkipped, isRepeat)
	if input.EventType == "repeat" && completionPct >= 20.0 {
		derivedEventType = "repeat"
	}

	history, _, deduplicated, err := s.repo.RecordPlaybackEvent(
		ctx,
		user.ID,
		track.ID,
		sessionID,
		startedAt,
		listeningDur,
		trackDur,
		completionPct,
		isSkipped,
		derivedEventType,
		score,
		now,
	)
	if err != nil {
		return models.ListeningHistory{}, err
	}

	if !deduplicated && s.onUpdate != nil {
		_ = s.onUpdate(ctx, user.ID)
	}
	if !deduplicated && s.analytics != nil {
		uid := user.ID
		_ = s.analytics.RecordEvent(ctx, &uid, track.ID, "play_start", completionPct, listeningDur, "stream")
		if isSkipped {
			_ = s.analytics.RecordEvent(ctx, &uid, track.ID, "skip", completionPct, listeningDur, "stream")
		} else if completionPct >= 90.0 {
			_ = s.analytics.RecordEvent(ctx, &uid, track.ID, "complete", completionPct, listeningDur, "stream")
		}
		if isRepeat {
			_ = s.analytics.RecordEvent(ctx, &uid, track.ID, "repeat", completionPct, listeningDur, "stream")
		}
	}

	return history, nil
}

func (s *ListeningService) LikeTrack(ctx context.Context, user *models.User, track models.Track) (models.UserTrackInteraction, bool, error) {
	changed, item, err := s.repo.SetTrackLike(ctx, user.ID, track.ID, true, s.cfg.InteractionWeights.Liked)
	if err != nil {
		return models.UserTrackInteraction{}, false, err
	}
	if changed && s.onUpdate != nil {
		_ = s.onUpdate(ctx, user.ID)
	}
	if changed && s.analytics != nil {
		uid := user.ID
		_ = s.analytics.RecordEvent(ctx, &uid, track.ID, "like", 0, 0, "interaction")
	}
	return item, changed, nil
}

func (s *ListeningService) UnlikeTrack(ctx context.Context, user *models.User, track models.Track) (models.UserTrackInteraction, bool, error) {
	changed, item, err := s.repo.SetTrackLike(ctx, user.ID, track.ID, false, s.cfg.InteractionWeights.Liked)
	if err != nil {
		return models.UserTrackInteraction{}, false, err
	}
	if changed && s.onUpdate != nil {
		_ = s.onUpdate(ctx, user.ID)
	}
	return item, changed, nil
}

func (s *ListeningService) SaveTrack(ctx context.Context, user *models.User, track models.Track) (models.UserTrackInteraction, bool, error) {
	changed, item, err := s.repo.SetTrackSave(ctx, user.ID, track.ID, true, s.cfg.InteractionWeights.Saved)
	if err != nil {
		return models.UserTrackInteraction{}, false, err
	}
	if changed && s.onUpdate != nil {
		_ = s.onUpdate(ctx, user.ID)
	}
	if changed && s.analytics != nil {
		uid := user.ID
		_ = s.analytics.RecordEvent(ctx, &uid, track.ID, "save", 0, 0, "interaction")
	}
	return item, changed, nil
}

func (s *ListeningService) UnsaveTrack(ctx context.Context, user *models.User, track models.Track) (models.UserTrackInteraction, bool, error) {
	changed, item, err := s.repo.SetTrackSave(ctx, user.ID, track.ID, false, s.cfg.InteractionWeights.Saved)
	if err != nil {
		return models.UserTrackInteraction{}, false, err
	}
	if changed && s.onUpdate != nil {
		_ = s.onUpdate(ctx, user.ID)
	}
	return item, changed, nil
}

func (s *ListeningService) RecordPlaylistAdd(ctx context.Context, userID, trackID int64) error {
	if err := s.repo.RecordPlaylistAdd(ctx, userID, trackID, s.cfg.InteractionWeights.PlaylistAdd); err != nil {
		return err
	}
	if s.onUpdate != nil {
		_ = s.onUpdate(ctx, userID)
	}
	if s.analytics != nil {
		uid := userID
		_ = s.analytics.RecordEvent(ctx, &uid, trackID, "playlist_add", 0, 0, "playlist")
	}
	return nil
}

func (s *ListeningService) PruneOldRecords(ctx context.Context) (int64, error) {
	cutoff := date.Now(ctx).Add(-s.cfg.HistoryRetention)
	return s.repo.PruneOldHistories(ctx, cutoff)
}

func (s *ListeningService) ListLikedTracksForUser(ctx context.Context, userID int64) ([]models.Track, error) {
	return s.repo.ListLikedTracksForUser(ctx, userID)
}
