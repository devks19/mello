package repository

import (
	"context"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type ListeningRepository struct{}

func NewListeningRepository() *ListeningRepository {
	return &ListeningRepository{}
}

func (r *ListeningRepository) FindOrInitInteraction(ctx context.Context, userID, trackID int64) (models.UserTrackInteraction, error) {
	item, err := model.Query[models.UserTrackInteraction]().
		WhereEq("user_id", userID).
		WhereEq("track_id", trackID).
		First(ctx)
	if err == nil {
		return item, nil
	}
	if !db.IsNotFound(err) {
		return models.UserTrackInteraction{}, err
	}

	item = models.UserTrackInteraction{
		UserID:  userID,
		TrackID: trackID,
	}
	if createErr := model.Create(ctx, &item); createErr != nil {
		return model.Query[models.UserTrackInteraction]().
			WhereEq("user_id", userID).
			WhereEq("track_id", trackID).
			First(ctx)
	}
	return item, nil
}

// RecordPlaybackEvent stores a listening history event idempotently per playback session for play/complete/skip updates,
// while updating the user's track interaction summary inside a single transaction.
func (r *ListeningRepository) RecordPlaybackEvent(
	ctx context.Context,
	userID int64,
	trackID int64,
	sessionID string,
	startedAt time.Time,
	listeningDuration float64,
	trackDuration float64,
	completionPct float64,
	isSkipped bool,
	eventType string,
	interactionScore float64,
	eventAt time.Time,
) (history models.ListeningHistory, repeated bool, deduplicated bool, err error) {
	err = db.Transaction(ctx, func(tx context.Context) error {
		now := date.Now(tx)

		if sessionID != "" && eventType != "repeat" {
			existing, findErr := model.Query[models.ListeningHistory]().
				WhereEq("user_id", userID).
				WhereEq("track_id", trackID).
				WhereEq("playback_session_id", sessionID).
				WhereIn("event_type", []string{"play", "complete", "skip"}).
				First(tx)
			if findErr == nil {
				if completionPct <= existing.CompletionPercentage && !isSkipped {
					history = existing
					deduplicated = true
					return nil
				}
				if updateErr := model.Update(tx, &existing, db.Values{
					"listening_duration_seconds": listeningDuration,
					"track_duration_seconds":     trackDuration,
					"completion_percentage":      completionPct,
					"is_skipped":                 isSkipped,
					"event_type":                 eventType,
					"interaction_score":          interactionScore,
					"event_at":                   eventAt,
				}); updateErr != nil {
					return updateErr
				}
				if isSkipped && !existing.IsSkipped {
					if _, uErr := db.Table("user_track_interactions").
						WhereEq("user_id", userID).
						WhereEq("track_id", trackID).
						Increment(tx, "skip_count", 1); uErr != nil {
						return uErr
					}
				}
				history = existing
				return nil
			} else if !db.IsNotFound(findErr) {
				return findErr
			}
		}

		interaction, iErr := r.FindOrInitInteraction(tx, userID, trackID)
		if iErr != nil {
			return iErr
		}
		repeated = interaction.PlayCount > 0 && completionPct >= 20

		history = models.ListeningHistory{
			UserID:                   userID,
			TrackID:                  trackID,
			PlaybackSessionID:        sessionID,
			StartedAt:                startedAt,
			ListeningDurationSeconds: listeningDuration,
			TrackDurationSeconds:     trackDuration,
			CompletionPercentage:     completionPct,
			IsSkipped:                isSkipped,
			EventType:                eventType,
			InteractionScore:         interactionScore,
			EventAt:                  eventAt,
			CreatedAt:                &now,
		}
		if createErr := model.Create(tx, &history); createErr != nil {
			return createErr
		}

		nextPlays := interaction.PlayCount + 1
		nextSkips := interaction.SkipCount
		if isSkipped {
			nextSkips++
		}

		return model.Update(tx, &interaction, db.Values{
			"play_count":     nextPlays,
			"skip_count":     nextSkips,
			"last_played_at": eventAt,
		})
	})
	return history, repeated, deduplicated, err
}

func (r *ListeningRepository) SetTrackLike(ctx context.Context, userID, trackID int64, liked bool, likeScore float64) (changed bool, interaction models.UserTrackInteraction, err error) {
	err = db.Transaction(ctx, func(tx context.Context) error {
		item, fErr := r.FindOrInitInteraction(tx, userID, trackID)
		if fErr != nil {
			return fErr
		}
		if item.IsLiked == liked {
			interaction = item
			changed = false
			return nil
		}

		now := date.Now(tx)
		values := db.Values{"is_liked": liked}
		eventType := "unlike"
		score := 0.0
		if liked {
			values["liked_at"] = now
			eventType = "like"
			score = likeScore
		} else {
			values["liked_at"] = nil
		}

		if uErr := model.Update(tx, &item, values); uErr != nil {
			return uErr
		}

		history := models.ListeningHistory{
			UserID:            userID,
			TrackID:           trackID,
			PlaybackSessionID: "interaction-like",
			StartedAt:         now,
			EventType:         eventType,
			InteractionScore:  score,
			EventAt:           now,
			CreatedAt:         &now,
		}
		if cErr := model.Create(tx, &history); cErr != nil {
			return cErr
		}

		changed = true
		interaction = item
		return nil
	})
	return changed, interaction, err
}

func (r *ListeningRepository) SetTrackSave(ctx context.Context, userID, trackID int64, saved bool, saveScore float64) (changed bool, interaction models.UserTrackInteraction, err error) {
	err = db.Transaction(ctx, func(tx context.Context) error {
		item, fErr := r.FindOrInitInteraction(tx, userID, trackID)
		if fErr != nil {
			return fErr
		}
		if item.IsSaved == saved {
			interaction = item
			changed = false
			return nil
		}

		now := date.Now(tx)
		values := db.Values{"is_saved": saved}
		eventType := "unsave"
		score := 0.0
		if saved {
			values["saved_at"] = now
			eventType = "save"
			score = saveScore
		} else {
			values["saved_at"] = nil
		}

		if uErr := model.Update(tx, &item, values); uErr != nil {
			return uErr
		}

		history := models.ListeningHistory{
			UserID:            userID,
			TrackID:           trackID,
			PlaybackSessionID: "interaction-save",
			StartedAt:         now,
			EventType:         eventType,
			InteractionScore:  score,
			EventAt:           now,
			CreatedAt:         &now,
		}
		if cErr := model.Create(tx, &history); cErr != nil {
			return cErr
		}

		changed = true
		interaction = item
		return nil
	})
	return changed, interaction, err
}

func (r *ListeningRepository) RecordPlaylistAdd(ctx context.Context, userID, trackID int64, playlistScore float64) error {
	return db.Transaction(ctx, func(tx context.Context) error {
		item, fErr := r.FindOrInitInteraction(tx, userID, trackID)
		if fErr != nil {
			return fErr
		}
		if uErr := model.Update(tx, &item, db.Values{
			"playlist_add_count": item.PlaylistAddCount + 1,
		}); uErr != nil {
			return uErr
		}

		now := date.Now(tx)
		history := models.ListeningHistory{
			UserID:            userID,
			TrackID:           trackID,
			PlaybackSessionID: "interaction-playlist",
			StartedAt:         now,
			EventType:         "playlist_add",
			InteractionScore:  playlistScore,
			EventAt:           now,
			CreatedAt:         &now,
		}
		return model.Create(tx, &history)
	})
}

func (r *ListeningRepository) ListRecentHistoriesForUser(ctx context.Context, userID int64, since time.Time, limit int) ([]models.ListeningHistory, error) {
	return model.Query[models.ListeningHistory]().
		With("track").
		WhereEq("user_id", userID).
		WhereGt("event_at", since).
		OrderByDesc("event_at").
		OrderByDesc("id").
		Limit(limit).
		Get(ctx)
}

func (r *ListeningRepository) ListAllHistoriesForUser(ctx context.Context, userID int64, since time.Time) ([]models.ListeningHistory, error) {
	return model.Query[models.ListeningHistory]().
		With("track").
		WhereEq("user_id", userID).
		WhereGt("event_at", since).
		OrderByDesc("event_at").
		Get(ctx)
}

func (r *ListeningRepository) ListUserInteractions(ctx context.Context, userID int64) ([]models.UserTrackInteraction, error) {
	return model.Query[models.UserTrackInteraction]().
		With("track").
		WhereEq("user_id", userID).
		Get(ctx)
}

func (r *ListeningRepository) ListLikedTracksForUser(ctx context.Context, userID int64) ([]models.Track, error) {
	rows, err := model.Query[models.UserTrackInteraction]().
		With("track").
		WhereEq("user_id", userID).
		WhereEq("is_liked", true).
		OrderByDesc("liked_at").
		OrderByDesc("id").
		Get(ctx)
	if err != nil {
		return nil, err
	}

	tracks := make([]models.Track, 0, len(rows))
	for _, row := range rows {
		if row.Track != nil && row.Track.IsPublished {
			tracks = append(tracks, *row.Track)
		}
	}
	return tracks, nil
}

func (r *ListeningRepository) ListUserIDsWithHistory(ctx context.Context, since time.Time) ([]int64, error) {
	type userRow struct {
		UserID int64 `json:"user_id"`
	}
	rows, err := db.Table("listening_histories").
		Select("user_id").
		WhereGt("event_at", since).
		Distinct().
		Get[userRow](ctx)
	if err != nil {
		return nil, err
	}
	ids := make([]int64, len(rows))
	for i, row := range rows {
		ids[i] = row.UserID
	}
	return ids, nil
}

func (r *ListeningRepository) PruneOldHistories(ctx context.Context, cutoff time.Time) (int64, error) {
	return db.Table("listening_histories").
		Where("event_at", "<", cutoff).
		Delete(ctx)
}
