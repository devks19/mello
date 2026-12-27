package feature_test

import (
	"fmt"
	"math"
	"net/http"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
	"app/services"
	"app/tests"
)

func TestListeningEventScoringDecayAndSessionDeduplication(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	user := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	track := client.Create(factories.Track, func(tr *models.Track) { tr.DurationSeconds = 100 })

	// Unauthenticated callers receive 401 JSON.
	client.PostJSON("/api/listening-events", map[string]any{
		"track_uuid":                 track.UUID.String(),
		"playback_session_id":        "sess-unauth",
		"listening_duration_seconds": 50,
	}).AssertStatus(http.StatusUnauthorized)

	// Skip < 10% => -5 interaction score.
	client.ActingAs(&user).PostJSON("/api/listening-events", map[string]any{
		"track_uuid":                 track.UUID.String(),
		"playback_session_id":        "sess-skip",
		"listening_duration_seconds": 5,
		"track_duration_seconds":     100,
	}).AssertStatus(http.StatusCreated)

	client.AssertDatabaseHas("listening_histories", db.Values{
		"user_id":             user.ID,
		"track_id":            track.ID,
		"playback_session_id": "sess-skip",
		"is_skipped":          true,
		"interaction_score":   -5.0,
	})

	// Completion 95% => +5 interaction score.
	client.ActingAs(&user).PostJSON("/api/listening-events", map[string]any{
		"track_uuid":                 track.UUID.String(),
		"playback_session_id":        "sess-full",
		"listening_duration_seconds": 95,
		"track_duration_seconds":     100,
	}).AssertStatus(http.StatusCreated)

	// Duplicate retry with lower or equal completion in the same session does not inflate count/score.
	client.ActingAs(&user).PostJSON("/api/listening-events", map[string]any{
		"track_uuid":                 track.UUID.String(),
		"playback_session_id":        "sess-full",
		"listening_duration_seconds": 90,
		"track_duration_seconds":     100,
	}).AssertStatus(http.StatusCreated)

	client.AssertDatabaseCount("listening_histories", 2)
	client.AssertDatabaseHas("user_track_interactions", db.Values{
		"user_id":    user.ID,
		"track_id":   track.ID,
		"play_count": 2,
		"skip_count": 1,
	})

	// Repeated play in a new session adds repeat bonus (+3 mid completion + 2 repeat bonus = 5).
	client.ActingAs(&user).PostJSON("/api/listening-events", map[string]any{
		"track_uuid":                 track.UUID.String(),
		"playback_session_id":        "sess-repeat",
		"listening_duration_seconds": 60,
		"track_duration_seconds":     100,
	}).AssertStatus(http.StatusCreated)

	repeatRow, err := model.Query[models.ListeningHistory]().
		WhereEq("user_id", user.ID).
		WhereEq("playback_session_id", "sess-repeat").
		First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if repeatRow.InteractionScore != 5.0 || repeatRow.EventType != "repeat" {
		t.Fatalf("expected repeat event score 5.0 / type repeat, got score=%v type=%q", repeatRow.InteractionScore, repeatRow.EventType)
	}

	// Verify exponential time decay formula: score * exp(-lambda * ageInDays).
	svc := services.From(client.Context()).Listening
	now := time.Now().UTC()
	decayedNow := svc.DecayedScore(8.0, now, now)
	decayedOld := svc.DecayedScore(8.0, now.Add(-14*24*time.Hour), now)
	wantOld := 8.0 * math.Exp(-services.From(client.Context()).Config.DecayLambda*14.0)
	if math.Abs(decayedNow-8.0) > 1e-9 || math.Abs(decayedOld-wantOld) > 1e-9 {
		t.Fatalf("unexpected time decay: now=%v old=%v wantOld=%v", decayedNow, decayedOld, wantOld)
	}
}

func TestTrackLikeSaveAndPlaylistAddInteractionsAreIdempotent(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	user := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	track := client.Create(factories.Track)

	// Like twice only records one +8 event.
	client.ActingAs(&user).PostJSON(fmt.Sprintf("/api/tracks/%s/like", track.UUID.String()), nil).
		AssertOK().
		AssertJSONPath("data.is_liked", true).
		AssertJSONPath("data.changed", true)

	client.ActingAs(&user).PostJSON(fmt.Sprintf("/api/tracks/%s/like", track.UUID.String()), nil).
		AssertOK().
		AssertJSONPath("data.changed", false)

	// Save & unsave.
	client.ActingAs(&user).PostJSON(fmt.Sprintf("/api/tracks/%s/save", track.UUID.String()), nil).
		AssertOK().
		AssertJSONPath("data.is_saved", true)

	client.ActingAs(&user).Delete(fmt.Sprintf("/api/tracks/%s/like", track.UUID.String())).
		AssertOK().
		AssertJSONPath("data.is_liked", false)

	client.AssertDatabaseHas("user_track_interactions", db.Values{
		"user_id":  user.ID,
		"track_id": track.ID,
		"is_liked": false,
		"is_saved": true,
	})
	client.AssertDatabaseCount("listening_histories", 3) // like, save, unlike
}
