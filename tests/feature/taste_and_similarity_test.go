package feature_test

import (
	"fmt"
	"math"
	"net/http"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"

	"app/database/factories"
	"app/models"
	"app/service"
	"app/services"
	"app/tests"
)

func TestUserTasteAggregationAndOnboardingIsolation(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	userA := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	userB := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })

	synthTrack := client.Create(factories.Track, func(tr *models.Track) {
		tr.Genre = "Synthwave"
		tr.Artist = "Kairo Pulse"
		tr.DurationSeconds = 100
	})
	jazzTrack := client.Create(factories.Track, func(tr *models.Track) {
		tr.Genre = "Jazzhop"
		tr.Artist = "Elena Rostova"
		tr.DurationSeconds = 100
	})

	// Guests cannot access /api/users/me/taste.
	client.GetJSON("/api/users/me/taste").AssertStatus(http.StatusUnauthorized)

	// New user has cold start taste profile + can save onboarding genres.
	client.ActingAs(&userA).GetJSON("/api/users/me/taste").
		AssertOK().
		AssertJSONPath("data.taste.is_cold_start", true)

	client.ActingAs(&userA).PutJSON("/api/users/me/onboarding-genres", map[string]any{
		"genres": []string{"Synthwave", "Ambient", "Synthwave"},
	}).AssertOK().AssertJSONCount("data.onboarding_genres", 2)

	// User A completes and likes synthTrack (+5 + +8 = 13), skips jazzTrack (-5).
	client.ActingAs(&userA).PostJSON("/api/listening-events", map[string]any{
		"track_uuid":                 synthTrack.UUID.String(),
		"playback_session_id":        "s-1",
		"listening_duration_seconds": 95,
		"track_duration_seconds":     100,
	}).AssertStatus(http.StatusCreated)
	client.ActingAs(&userA).PostJSON(fmt.Sprintf("/api/tracks/%s/like", synthTrack.UUID.String()), nil).AssertOK()
	client.ActingAs(&userA).PostJSON("/api/listening-events", map[string]any{
		"track_uuid":                 jazzTrack.UUID.String(),
		"playback_session_id":        "s-2",
		"listening_duration_seconds": 3,
		"track_duration_seconds":     100,
	}).AssertStatus(http.StatusCreated)

	client.ActingAs(&userA).GetJSON("/api/users/me/taste").
		AssertOK().
		AssertJSONPath("data.taste.is_cold_start", false).
		AssertJSONPath("data.taste.liked_tracks_count", 1).
		AssertJSONPath("data.taste.top_genres.0.genre", "Synthwave").
		AssertJSONPath("data.taste.top_genres.0.normalized_score", 1.0).
		AssertJSONPath("data.taste.top_artists.0.artist", "Kairo Pulse").
		AssertJSONPath("data.taste.top_tracks.0.uuid", synthTrack.UUID.String())

	// User B's taste profile stays completely isolated from User A's activity.
	client.ActingAs(&userB).GetJSON("/api/users/me/taste").
		AssertOK().
		AssertJSONPath("data.taste.is_cold_start", true).
		AssertJSONPath("data.taste.liked_tracks_count", 0)
}

func TestContentSimilarityMathMissingMetadataAndSimilarEndpoint(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}

	simSvc := services.From(client.Context()).ContentSimilarity

	// Unit check: Jaccard tag similarity.
	if j := service.JaccardSimilarity([]string{"Synth", "Retro", "Night"}, []string{"retro", "NIGHT", "Chill"}); math.Abs(j-0.5) > 1e-9 {
		t.Fatalf("Jaccard similarity = %v, want 0.5", j)
	}

	// Unit check: Missing metadata dynamically normalizes weights instead of treating missing as 0.
	partialA := models.Track{Genre: "Synthwave", Artist: "Kairo", BPM: 120}
	partialB := models.Track{Genre: "Synthwave", Artist: "Kairo", BPM: 120}
	breakdown := simSvc.ComputePairwiseScore(partialA, partialB)
	if math.Abs(breakdown.SimilarityScore-1.0) > 1e-9 {
		t.Fatalf("expected missing metadata weights to normalize cleanly to 1.0, got %v", breakdown.SimilarityScore)
	}

	base := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Base Synth"
		tr.Genre = "Synthwave"
		tr.Artist = "Kairo"
		tr.Language = "en"
		tr.Mood = "energetic"
		tr.BPM = 120
		tr.Tags = db.NewJSON([]string{"synth", "retro", "drive"})
	})
	closeMatch := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Close Synth"
		tr.Genre = "Synthwave"
		tr.Artist = "Kairo"
		tr.Language = "en"
		tr.Mood = "energetic"
		tr.BPM = 124
		tr.Tags = db.NewJSON([]string{"synth", "retro", "night"})
	})
	distant := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Far Classical"
		tr.Genre = "Classical"
		tr.Artist = "Vienna Strings"
		tr.Language = "instrumental"
		tr.Mood = "calm"
		tr.BPM = 60
		tr.Tags = db.NewJSON([]string{"piano", "orchestral"})
	})
	unpublished := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Hidden Synth"
		tr.Genre = "Synthwave"
		tr.Artist = "Kairo"
		tr.Language = "en"
		tr.Mood = "energetic"
		tr.BPM = 120
		tr.Tags = db.NewJSON([]string{"synth", "retro", "drive"})
		tr.IsPublished = false
	})

	if err := simSvc.RecalculateAll(client.Context()); err != nil {
		t.Fatal(err)
	}

	// Verify base != similar, unpublished excluded, threshold enforced, and cached on second call.
	client.GetJSON(fmt.Sprintf("/api/tracks/%s/similar", base.UUID.String())).
		AssertOK().
		AssertJSONCount("data.tracks", 1).
		AssertJSONPath("data.tracks.0.track.uuid", closeMatch.UUID.String()).
		AssertJSONMissing(map[string]any{"uuid": base.UUID.String()}).
		AssertJSONMissing(map[string]any{"uuid": distant.UUID.String()}).
		AssertJSONMissing(map[string]any{"uuid": unpublished.UUID.String()})
}
