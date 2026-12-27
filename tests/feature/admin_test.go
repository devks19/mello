package feature_test

import (
	"bytes"
	"fmt"
	"image/png"
	"net/http"
	"net/url"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/database/factories"
	"app/models"
	"app/services"
	"app/support/media"
	"app/tests"
)

func TestAdminSettingsHubAndSubPagesRender(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	adminRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "admin")
	admin := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &adminRole.ID
	})
	client.CreateMany(2, factories.Track)

	client.ActingAs(&admin).Get("/admin").
		AssertOK().
		AssertInertia("Admin/Index").
		AssertPropCount("tracks", 2)

	client.ActingAs(&admin).Get("/admin/uploads").
		AssertOK().
		AssertInertia("Admin/Uploads").
		AssertPropCount("tracks", 2)

	client.ActingAs(&admin).Get("/admin/artwork").
		AssertOK().
		AssertInertia("Admin/Artwork").
		AssertPropCount("tracks", 2)

	client.ActingAs(&admin).Get("/settings").
		AssertRedirect("/admin")

	normalUser := client.Create(factories.User)
	client.ActingAs(&normalUser).Get("/settings").
		AssertOK().
		AssertInertia("Settings/Index")

	client.ActingAs(&admin).Get("/admin/roles").
		AssertOK().
		AssertInertia("Admin/Roles")

	client.ActingAs(&admin).Get("/admin/users").
		AssertOK().
		AssertInertia("Admin/Users")

	client.ActingAs(&admin).Get("/admin/genres").
		AssertOK().
		AssertInertia("Admin/Genres")

	client.ActingAs(&admin).Get("/admin/playlists").
		AssertOK().
		AssertInertia("Admin/Playlists")
}

func TestAdminCanCustomizeGenresAndManagePublicPlaylists(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	adminRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "admin")
	admin := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &adminRole.ID
	})
	track := client.Create(factories.Track, func(tr *models.Track) {
		tr.Genre = "CustomSynth"
	})

	// Admin creates a custom genre, sees it dynamically in /admin/uploads, renames it, and deletes it.
	client.ActingAs(&admin).From("/admin/genres").
		PostJSON("/admin/genres", map[string]any{
			"name":        "CustomSynth",
			"description": "Retro wave custom genre",
		}).
		AssertRedirect("/admin/genres")

	genre, err := model.Query[models.Genre]().WhereEq("name", "CustomSynth").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&admin).Get("/admin/uploads").
		AssertOK().
		AssertInertia("Admin/Uploads").
		AssertProp("genres.0.name", "CustomSynth")

	client.ActingAs(&admin).From("/admin/genres").
		PatchJSON(fmt.Sprintf("/admin/genres/%d", genre.ID), map[string]any{
			"name":        "HyperSynth",
			"description": "Updated genre",
		}).
		AssertRedirect("/admin/genres")

	client.AssertDatabaseHas("tracks", db.Values{"id": track.ID, "genre": "HyperSynth"})

	client.ActingAs(&admin).From("/admin/genres").
		Delete(fmt.Sprintf("/admin/genres/%d", genre.ID)).
		AssertRedirect("/admin/genres")
	client.AssertModelMissing(&genre)

	// Admin creates a public playlist, edits it, manages tracks, and sees it on the Home Feed.
	client.ActingAs(&admin).From("/admin/playlists").
		PostJSON("/admin/playlists", map[string]any{
			"name":        "Admin Top Picks",
			"description": "Featured for everyone",
			"track_ids":   []int64{track.ID},
		}).
		AssertRedirect("/admin/playlists")

	pubPlaylist, err := model.Query[models.Playlist]().WhereEq("name", "Admin Top Picks").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if !pubPlaylist.IsPublic {
		t.Fatalf("expected public playlist is_public=true")
	}

	client.Get("/").
		AssertOK().
		AssertPropCount("publicPlaylists", 1)

	client.ActingAs(&admin).From("/admin/playlists").
		PatchJSON(fmt.Sprintf("/admin/playlists/%s", pubPlaylist.UUID.String()), map[string]any{
			"name":        "Admin Picks v2",
			"description": "Updated description",
		}).
		AssertRedirect("/admin/playlists")

	client.ActingAs(&admin).From("/admin/playlists").
		Delete(fmt.Sprintf("/admin/playlists/%s", pubPlaylist.UUID.String())).
		AssertRedirect("/admin/playlists")
	client.AssertModelMissing(&pubPlaylist)
}

func TestAdminCanUploadAudioCoverArtAndBufferPeriod(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	adminRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "admin")
	admin := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &adminRole.ID
	})

	wav, _ := media.GenerateWAV(media.TrackSpec{
		Seed:            "admin-upload",
		BPM:             120,
		DurationSeconds: 6,
		WaveformBars:    64,
	})
	cover, _, err := media.GenerateArtworkPNG("admin-cover", "#10b981", 200)
	if err != nil {
		t.Fatal(err)
	}

	res := client.ActingAs(&admin).From("/admin/uploads").Upload(
		"/admin/tracks",
		url.Values{
			"title":          {"Uploaded Horizon"},
			"artist":         {"Admin Producer"},
			"album":          {"Studio Uploads"},
			"genre":          {"Electronic"},
			"tags":           {"Chill, #Late Night, synthwave"},
			"bpm":            {"120"},
			"accent_color":   {"#10b981"},
			"buffer_seconds": {"3"},
		},
		webtest.File{Field: "audio", Name: "horizon.wav", Content: wav},
		webtest.File{Field: "cover_art", Name: "cover.png", Content: cover},
	)

	res.AssertRedirect("/admin/uploads")

	track, err := model.Query[models.Track]().
		WhereEq("title", "Uploaded Horizon").
		First(client.Context())
	if err != nil {
		t.Fatal(err)
	}

	wantChunkSize := media.SampleRate * media.FrameBytes * 3
	if track.BufferSeconds != 3 || track.ChunkSize != wantChunkSize {
		t.Fatalf("got buffer=%ds chunk=%d, want buffer=3s chunk=%d", track.BufferSeconds, track.ChunkSize, wantChunkSize)
	}
	if track.AudioPath != fmt.Sprintf("tracks/%s.wav", track.UUID.String()) {
		t.Fatalf("expected UUID audio path, got %q", track.AudioPath)
	}
	if track.ArtPath == nil || *track.ArtPath != fmt.Sprintf("artworks/tracks/%s.png", track.UUID.String()) {
		t.Fatalf("expected UUID custom cover art path, got %v", track.ArtPath)
	}

	client.Disk("local").AssertExists(track.AudioPath)
	client.Disk("local").AssertExists(*track.ArtPath)

	if len(track.Tags.V) != 3 || track.Tags.V[0] != "chill" || track.Tags.V[1] != "late night" || track.Tags.V[2] != "synthwave" {
		t.Fatalf("expected normalized tags [chill, late night, synthwave], got %#v", track.Tags.V)
	}

	// Streaming Chunk 0 returns strictly 3 seconds (264,600 bytes), not the whole 6-second file.
	streamRes := client.WithHeader("Range", "bytes=0-").
		Get(fmt.Sprintf("/api/tracks/%s/stream", track.UUID.String())).
		AssertStatus(http.StatusPartialContent).
		AssertHeader("X-Buffer-Seconds", "3").
		AssertHeader("X-Chunk-Index", "0")

	if len(streamRes.Body) != wantChunkSize {
		t.Fatalf("streamed %d bytes, want %d (3s buffer)", len(streamRes.Body), wantChunkSize)
	}

	// Custom uploaded cover art is resized and cached (prewarmed on upload -> HIT).
	artRes := client.Get(fmt.Sprintf("/api/tracks/%s/artwork?size=thumb", track.UUID.String())).
		AssertOK().
		AssertHeader("Content-Type", "image/png").
		AssertHeader("X-Artwork-Dimensions", "96x96").
		AssertHeader("X-Artwork-Cache", "HIT")

	img, err := png.Decode(bytes.NewBufferString(artRes.Body))
	if err != nil {
		t.Fatalf("expected valid PNG: %v", err)
	}
	if img.Bounds().Dx() != 96 || img.Bounds().Dy() != 96 {
		t.Fatalf("got %dx%d, want 96x96", img.Bounds().Dx(), img.Bounds().Dy())
	}
}

func TestAdminCanUpdateBufferPeriodAndDeleteTrack(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	adminRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "admin")
	admin := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &adminRole.ID
	})
	track := client.Create(factories.Track)

	client.ActingAs(&admin).From("/admin/uploads").
		PatchJSON(fmt.Sprintf("/admin/tracks/%s", track.UUID.String()), map[string]any{
			"title":          "Updated Track Title",
			"bpm":            132,
			"accent_color":   "#06b6d4",
			"buffer_seconds": 4,
		}).
		AssertRedirect("/admin/uploads")

	client.AssertDatabaseHas("tracks", db.Values{
		"id":             track.ID,
		"title":          "Updated Track Title",
		"bpm":            132,
		"accent_color":   "#06b6d4",
		"buffer_seconds": 4,
	})

	client.ActingAs(&admin).From("/admin/uploads").
		Delete(fmt.Sprintf("/admin/tracks/%s", track.UUID.String())).
		AssertRedirect("/admin/uploads")

	client.AssertModelMissing(&track)
}

func TestAdminUploadValidatesRequiredFields(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	adminRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "admin")
	admin := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &adminRole.ID
	})

	client.ActingAs(&admin).From("/admin/uploads").
		Post("/admin/tracks", url.Values{
			"title":          {"A"},
			"bpm":            {"20"},
			"accent_color":   {"not-a-color"},
			"buffer_seconds": {"0"},
		}).
		AssertRedirectBackWithErrors("title", "bpm", "accent_color", "buffer_seconds", "audio")
}

func TestAdminRecommendationPerformanceCapsListsAtFiveAndLikedPlaylistWorks(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	svc := services.From(client.Context())
	if err := svc.RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	adminRole, _ := svc.RBAC.FindRoleBySlug(client.Context(), "admin")
	admin := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &adminRole.ID
	})
	user := client.Create(factories.User)
	other := client.Create(factories.User)

	// Create 7 tracks across distinct genres to verify strict top-5 cap.
	genres := []string{"Electronic", "Synthwave", "Ambient", "Bollywood", "Lo-Fi", "Indie", "Jazz"}
	tracks := make([]models.Track, len(genres))
	for i, g := range genres {
		tracks[i] = client.Create(factories.Track, func(tr *models.Track) {
			tr.Genre = g
			tr.PlayCount = int64(10 - i)
		})
		_, _, _ = svc.Listening.LikeTrack(client.Context(), &user, tracks[i])
	}
	if err := svc.UserTaste.RecalculateUserPreferences(client.Context(), user.ID); err != nil {
		t.Fatal(err)
	}

	// Admin recommendation performance page renders cleanly and caps all 4 lists at 5.
	client.ActingAs(&admin).Get("/admin/recommendations").
		AssertOK().
		AssertInertia("Admin/Recommendations")

	report, err := svc.Analytics.PerformanceReport(client.Context(), 5)
	if err != nil {
		t.Fatal(err)
	}
	if len(report.SongsPerformed) != 5 || len(report.GenresPerformed) != 5 || len(report.TopTastes) != 5 || len(report.TopSongs) != 5 {
		t.Fatalf("expected strict top 5 cap, got songs=%d genres=%d tastes=%d top=%d",
			len(report.SongsPerformed), len(report.GenresPerformed), len(report.TopTastes), len(report.TopSongs))
	}

	// Pinned Liked playlist is protected for guests and scoped per user.
	client.Get("/playlists/liked").AssertRedirect("/login")

	// Other user liked 0 tracks; main user liked 7 tracks.
	client.ActingAs(&other).Get("/playlists/liked").
		AssertOK().
		AssertInertia("Playlists/Show").
		AssertPropCount("playlist.tracks", 0)

	client.ActingAs(&user).Get("/playlists/liked").
		AssertOK().
		AssertInertia("Playlists/Show").
		AssertPropCount("playlist.tracks", 7)
}
