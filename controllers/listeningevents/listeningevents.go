package listeningevents

import (
	"time"
	"uuid"

	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/queue"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/controllers/apiresp"
	"app/entity"
	"app/jobs"
	"app/models"
	"app/policies"
	"app/services"
)

type StoreListeningEventForm struct {
	TrackUUID                string     `json:"track_uuid"`
	TrackID                  int64      `json:"track_id"`
	PlaybackSessionID        string     `json:"playback_session_id"`
	StartedAt                *time.Time `json:"started_at"`
	ListeningDurationSeconds float64    `json:"listening_duration_seconds"`
	TrackDurationSeconds     float64    `json:"track_duration_seconds"`
	Skipped                  *bool      `json:"skipped"`
	EventType                string     `json:"event_type"`
}

func (f *StoreListeningEventForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.PlaybackSessionID, rule.Max(128)),
		rule.Field(&f.ListeningDurationSeconds, rule.Min(0.0), rule.Max(86400.0)),
		rule.Field(&f.TrackDurationSeconds, rule.Min(0.0), rule.Max(86400.0)),
		rule.Field(&f.EventType, rule.In("", "play", "complete", "skip", "repeat")),
	)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("tracks.stream")); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[StoreListeningEventForm]()
	if err != nil {
		return web.Fail(err)
	}

	var track models.Track
	switch {
	case form.TrackUUID != "":
		parsed, pErr := uuid.Parse(form.TrackUUID)
		if pErr != nil {
			return apiresp.Error(422, "Invalid track_uuid.", map[string]any{"track_uuid": "Invalid track UUID format."})
		}
		track, err = model.Query[models.Track]().WhereEq("uuid", parsed).First(r)
	case form.TrackID > 0:
		track, err = model.Find[models.Track](r, form.TrackID)
	default:
		return apiresp.Error(422, "A track_uuid or track_id is required.", map[string]any{"track_uuid": "Please provide track_uuid or track_id."})
	}
	if err != nil {
		return web.Fail(err)
	}

	startedAt := time.Time{}
	if form.StartedAt != nil {
		startedAt = *form.StartedAt
	}

	user := models.CurrentUser(r)
	history, err := services.From(r).Listening.RecordListeningEvent(r, user, track, entity.ListeningEventInput{
		TrackUUID:                track.UUID.String(),
		PlaybackSessionID:        form.PlaybackSessionID,
		StartedAt:                startedAt,
		ListeningDurationSeconds: form.ListeningDurationSeconds,
		TrackDurationSeconds:     form.TrackDurationSeconds,
		Skipped:                  form.Skipped,
		EventType:                form.EventType,
	})
	if err != nil {
		return web.Fail(err)
	}

	_, _ = queue.Dispatch(r, jobs.UpdateUserPreferences{UserID: user.ID})

	return apiresp.Created("Listening event recorded successfully.", map[string]any{
		"event": history,
	})
}
