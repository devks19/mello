package feature_test

import (
	"encoding/json"
	"fmt"
	"math"
	"net/http"
	"sync"
	"testing"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/database/factories"
	"app/entity"
	"app/jobs"
	"app/models"
	"app/service"
	"app/services"
	"app/tests"
)

func TestCollaborativeFilteringCrossGenreDiscovery(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")

	u1 := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	u2 := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	u3 := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })

	seedTrack := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Synth Seed"
		tr.Genre = "Synthwave"
		tr.Artist = "Artist S"
	})
	crossGenreTrack := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Acoustic Discovery"
		tr.Genre = "Classical"
		tr.Artist = "Artist C"
		tr.Language = "instrumental"
		tr.Mood = "calm"
		tr.BPM = 70
		tr.Tags = db.NewJSON([]string{"piano"})
	})
	unpairedTrack := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Isolated Track"
		tr.Genre = "Rock"
		tr.Artist = "Artist R"
	})

	// Users u1 & u2 enjoy both seedTrack and crossGenreTrack (meets MinCollaborativeUsers=2).
	for _, u := range []models.User{u1, u2} {
		client.ActingAs(&u).PostJSON(fmt.Sprintf("/api/tracks/%s/like", seedTrack.UUID.String()), nil).AssertOK()
		client.ActingAs(&u).PostJSON(fmt.Sprintf("/api/tracks/%s/like", crossGenreTrack.UUID.String()), nil).AssertOK()
	}

	// User u3 only likes seedTrack and unpairedTrack once (below min shared threshold for unpairedTrack).
	client.ActingAs(&u3).PostJSON(fmt.Sprintf("/api/tracks/%s/like", seedTrack.UUID.String()), nil).AssertOK()
	client.ActingAs(&u3).PostJSON(fmt.Sprintf("/api/tracks/%s/like", unpairedTrack.UUID.String()), nil).AssertOK()

	client.Attempt(jobs.CalculateTrackCooccurrence{}).AssertSucceeded()

	// Users(seed)=3, Users(cross)=2, Shared=2 => Cosine = 2 / sqrt(3*2) = 2 / sqrt(6).
	cooc, err := model.Query[models.TrackCooccurrence]().
		WhereEq("track_id", seedTrack.ID).
		WhereEq("related_track_id", crossGenreTrack.ID).
		First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	wantCosine := 2.0 / math.Sqrt(6.0)
	if math.Abs(cooc.CosineScore-wantCosine) > 1e-6 || cooc.SharedUsersCount != 2 {
		t.Fatalf("got cosine=%v shared=%d, want cosine=%v shared=2", cooc.CosineScore, cooc.SharedUsersCount, wantCosine)
	}

	client.AssertDatabaseMissing("track_cooccurrences", db.Values{
		"track_id":         seedTrack.ID,
		"related_track_id": unpairedTrack.ID,
	})
}

func TestRecommendationRankingAndDynamicWeightRedistribution(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	ranking := services.From(client.Context()).Ranking
	now := time.Now().UTC()
	oldRelease := now.Add(-120 * 24 * time.Hour)

	tStrong := models.Track{
		ID:         1,
		Title:      "Strong Match",
		Genre:      "Synthwave",
		Artist:     "Fav Artist",
		PlayCount:  10,
		ReleasedAt: &now,
	}
	tSkipped := models.Track{
		ID:         2,
		Title:      "Skipped Match",
		Genre:      "Synthwave",
		Artist:     "Other Artist",
		PlayCount:  10,
		ReleasedAt: &oldRelease,
	}

	ranked := ranking.Rank(service.CandidateContext{
		Profile: entity.TasteProfile{IsColdStart: false},
		GenreScores: map[string]float64{
			"synthwave": 1.0,
		},
		ArtistScores: map[string]float64{
			"fav artist": 1.0,
		},
		MaxTrackPlayCount: 20,
		Candidates: []service.TrackCandidate{
			{
				Track:           tSkipped,
				HasContentScore: true,
				ContentScore:    0.9,
				SkipCount:       1,
			},
			{
				Track:           tStrong,
				HasContentScore: true,
				ContentScore:    1.0,
			},
		},
	}, now)

	if len(ranked) != 2 || ranked[0].Candidate.Track.ID != tStrong.ID {
		t.Fatalf("expected tStrong ranked first, got %+v", ranked)
	}
	// Missing collaborative signal redistributes weights instead of capping at 0.75.
	if ranked[0].FinalScore <= 1.0 {
		t.Fatalf("expected normalized hybrid + fav/freshness boost > 1.0, got %v", ranked[0].FinalScore)
	}
	if ranked[1].FinalScore >= ranked[0].FinalScore {
		t.Fatalf("expected skipped track score (%v) < strong match (%v)", ranked[1].FinalScore, ranked[0].FinalScore)
	}
}

func TestNewUserColdStartOnboardingAndTrendingRecommendations(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	newUser := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &userRole.ID
		u.OnboardingGenres = db.NewJSON([]string{"Jazzhop"})
	})

	client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Old Low Pop Synth"
		tr.Genre = "Synthwave"
		tr.PlayCount = 1
		old := time.Now().UTC().AddDate(-1, 0, 0)
		tr.ReleasedAt = &old
	})
	jazzTrack := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Onboarding Jazz Pick"
		tr.Genre = "Jazzhop"
		tr.PlayCount = 15
	})
	unpublished := client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Unpublished Track"
		tr.Genre = "Jazzhop"
		tr.PlayCount = 999
		tr.IsPublished = false
	})

	res := client.ActingAs(&newUser).GetJSON("/api/home/feed?limit=10").
		AssertOK().
		AssertJSONPath("isError", false).
		AssertJSONPath("data.tracks.0.track.uuid", jazzTrack.UUID.String()).
		AssertJSONMissing(map[string]any{"uuid": unpublished.UUID.String()})

	_ = res
}

func TestInfiniteFeedPaginationDuplicatePreventionAndUnavailableTracks(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	user := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })

	var unpublishedTrack models.Track
	genres := []string{"Synthwave", "Lo-Fi Chill", "Electronic", "Jazzhop", "House", "Ambient"}
	for i := range 25 {
		g := genres[i%len(genres)]
		client.Create(factories.Track, func(tr *models.Track) {
			tr.Title = fmt.Sprintf("Catalog Song %02d", i)
			tr.Artist = fmt.Sprintf("Artist %02d", i)
			tr.Genre = g
			tr.PlayCount = int64(25 - i)
		})
	}
	unpublishedTrack = client.Create(factories.Track, func(tr *models.Track) {
		tr.Title = "Draft Song"
		tr.IsPublished = false
	})

	// Cursor page 1 (10 items)
	p1 := client.ActingAs(&user).GetJSON("/api/home/feed?limit=10").
		AssertOK().
		AssertJSONCount("data.tracks", 10).
		AssertJSONPath("data.hasMore", true)

	var body1 struct {
		Data entity.HomeFeedPage `json:"data"`
	}
	if err := json.Unmarshal([]byte(p1.Body), &body1); err != nil {
		t.Fatal(err)
	}

	// Cursor page 2 (10 items)
	p2 := client.ActingAs(&user).GetJSON(fmt.Sprintf("/api/home/feed?cursor=%s&limit=10", body1.Data.NextCursor)).
		AssertOK().
		AssertJSONCount("data.tracks", 10).
		AssertJSONPath("data.hasMore", true)

	var body2 struct {
		Data entity.HomeFeedPage `json:"data"`
	}
	if err := json.Unmarshal([]byte(p2.Body), &body2); err != nil {
		t.Fatal(err)
	}

	// Cursor page 3 (remaining 5 items, batch finishes cleanly with hasMore=false)
	p3 := client.ActingAs(&user).GetJSON(fmt.Sprintf("/api/home/feed?cursor=%s&limit=10", body2.Data.NextCursor)).
		AssertOK().
		AssertJSONCount("data.tracks", 5).
		AssertJSONPath("data.hasMore", false)

	var body3 struct {
		Data entity.HomeFeedPage `json:"data"`
	}
	if err := json.Unmarshal([]byte(p3.Body), &body3); err != nil {
		t.Fatal(err)
	}

	seen := make(map[string]struct{}, 25)
	for _, item := range append(append(body1.Data.Tracks, body2.Data.Tracks...), body3.Data.Tracks...) {
		if item.Track.UUID == unpublishedTrack.UUID {
			t.Fatalf("unpublished track leaked into home feed")
		}
		if _, dup := seen[item.Track.UUID.String()]; dup {
			t.Fatalf("duplicate track served across cursor pages: %s", item.Track.UUID.String())
		}
		seen[item.Track.UUID.String()] = struct{}{}
	}
	if len(seen) != 25 {
		t.Fatalf("expected 25 unique published tracks across 3 pages, got %d", len(seen))
	}
}

func TestConcurrentBatchConsumptionAndExpiredBatchRecovery(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	user := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })

	for i := range 15 {
		client.Create(factories.Track, func(tr *models.Track) {
			tr.Title = fmt.Sprintf("Concurrent Song %02d", i)
			tr.Artist = fmt.Sprintf("Concurrent Artist %02d", i)
		})
	}

	// Pre-generate 1 batch of 12 items, then consume two 5-item pages concurrently via Row Lock.
	initial := client.ActingAs(&user).GetJSON("/api/home/feed?limit=2").AssertOK()
	var initBody struct {
		Data entity.HomeFeedPage `json:"data"`
	}
	_ = json.Unmarshal([]byte(initial.Body), &initBody)

	engine := services.From(client.Context()).Engine
	results := make([][]entity.RecommendedTrackItem, 2)
	var wg sync.WaitGroup
	for idx := range 2 {
		wg.Go(func() {
			concurrentCtx := db.Concurrent(client.Context())
			page, err := engine.GetHomeFeed(concurrentCtx, &user, initBody.Data.NextCursor, 5)
			if err != nil {
				t.Errorf("concurrent GetHomeFeed %d failed: %v", idx, err)
				return
			}
			results[idx] = page.Tracks
		})
	}
	wg.Wait()

	overlapCheck := make(map[string]struct{})
	for _, list := range results {
		for _, item := range list {
			if _, dup := overlapCheck[item.Track.UUID.String()]; dup {
				t.Fatalf("concurrent feed requests served overlapping track %s", item.Track.UUID.String())
			}
			overlapCheck[item.Track.UUID.String()] = struct{}{}
		}
	}
	if len(overlapCheck) != 10 {
		t.Fatalf("expected 10 unique tracks across two concurrent 5-item pages, got %d", len(overlapCheck))
	}

	// Expire active batch via DB timestamp backdate + scheduled ExpireRecommendationBatches job.
	if _, err := db.Table("recommendation_batches").
		WhereEq("id", initBody.Data.BatchID).
		Update(client.Context(), db.Values{"expires_at": time.Now().UTC().Add(-1 * time.Hour)}); err != nil {
		t.Fatal(err)
	}
	client.Attempt(jobs.ExpireRecommendationBatches{}).AssertSucceeded()
	client.AssertDatabaseHas("recommendation_batches", db.Values{
		"id":     initBody.Data.BatchID,
		"status": "expired",
	})

	// Requesting with the expired batch cursor gracefully creates a new active batch.
	freshRes := client.ActingAs(&user).GetJSON(fmt.Sprintf("/api/home/feed?cursor=%s&limit=5", initBody.Data.NextCursor)).AssertOK()
	var freshBody struct {
		Data entity.HomeFeedPage `json:"data"`
	}
	_ = json.Unmarshal([]byte(freshRes.Body), &freshBody)
	if freshBody.Data.BatchID == initBody.Data.BatchID || len(freshBody.Data.Tracks) == 0 {
		t.Fatalf("expected expired batch recovery to generate a new batch, old=%d new=%d", initBody.Data.BatchID, freshBody.Data.BatchID)
	}
}

func TestRecommendationAnalyticsAndAuthorizationBoundaries(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	adminRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "admin")
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")

	admin := client.Create(factories.User, func(u *models.User) { u.RoleID = &adminRole.ID })
	user := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })

	var firstTrack models.Track
	for i := range 4 {
		tr := client.Create(factories.Track, func(tr *models.Track) {
			tr.Title = fmt.Sprintf("Metric Track %d", i)
			tr.DurationSeconds = 100
		})
		if i == 0 {
			firstTrack = tr
		}
	}

	// Regular listener cannot access admin analytics summary.
	client.ActingAs(&user).GetJSON("/api/recommendations/analytics").AssertForbidden()

	// Feed fetch records 4 impressions; click + complete play + like update metrics cleanly.
	client.ActingAs(&user).GetJSON("/api/home/feed?limit=4").AssertOK()
	client.ActingAs(&user).PostJSON(fmt.Sprintf("/api/recommendations/tracks/%s/click", firstTrack.UUID.String()), map[string]any{"source": "home_feed"}).AssertOK()
	client.ActingAs(&user).PostJSON("/api/listening-events", map[string]any{
		"track_uuid":                 firstTrack.UUID.String(),
		"playback_session_id":        "analytics-sess",
		"listening_duration_seconds": 95,
		"track_duration_seconds":     100,
	}).AssertStatus(http.StatusCreated)
	client.ActingAs(&user).PostJSON(fmt.Sprintf("/api/tracks/%s/like", firstTrack.UUID.String()), nil).AssertOK()

	client.ActingAs(&admin).GetJSON("/api/recommendations/analytics").
		AssertOK().
		AssertJSONPath("data.metrics.impressions", 4.0).
		AssertJSONPath("data.metrics.clicks", 1.0).
		AssertJSONPath("data.metrics.play_starts", 1.0).
		AssertJSONPath("data.metrics.completions", 1.0).
		AssertJSONPath("data.metrics.likes", 1.0).
		AssertJSONPath("data.metrics.click_through_rate", 0.25).
		AssertJSONPath("data.metrics.completion_rate", 1.0)
}
