package feature_test

import (
	"bytes"
	"fmt"
	"image/png"
	"net/url"
	"strconv"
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

func TestPlaylistsAreScopedToUserProfileWhilePublicPlaylistsShow(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	userA := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	userB := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })

	publicPlaylist := client.Create(factories.Playlist, func(p *models.Playlist) { p.IsPublic = true })
	personalA := client.Create(factories.Playlist, func(p *models.Playlist) {
		p.UserID = &userA.ID
		p.IsPublic = false
	})
	track := client.Create(factories.Track)

	if err := model.AttachWith(client.Context(), &personalA, map[int64]db.Values{
		track.ID: {"position": 1},
	}, "tracks"); err != nil {
		t.Fatal(err)
	}

	// User A sees their personal playlist + public playlist.
	client.ActingAs(&userA).Get("/playlists").
		AssertOK().
		AssertInertia("Playlists/Index").
		AssertPropCount("playlists", 1).
		AssertPropCount("publicPlaylists", 1)

	client.ActingAs(&userA).GetRoute("playlists.show", &personalA).
		AssertOK().
		AssertInertia("Playlists/Show")

	// User B does NOT see User A's private playlist and gets 404 trying to view/edit/delete it.
	client.ActingAs(&userB).Get("/playlists").
		AssertOK().
		AssertPropCount("playlists", 0).
		AssertPropCount("publicPlaylists", 1)

	client.ActingAs(&userB).GetRoute("playlists.show", &personalA).AssertNotFound()
	client.ActingAs(&userB).PatchJSON(fmt.Sprintf("/playlists/%s", personalA.UUID.String()), map[string]any{"name": "Stolen"}).AssertNotFound()
	client.ActingAs(&userB).Delete(fmt.Sprintf("/playlists/%s", personalA.UUID.String())).AssertNotFound()

	// Both users can view Admin's public playlist, but neither can edit or delete it.
	client.ActingAs(&userB).GetRoute("playlists.show", &publicPlaylist).AssertOK()
	client.ActingAs(&userB).PatchJSON(fmt.Sprintf("/playlists/%s", publicPlaylist.UUID.String()), map[string]any{"name": "Hacked"}).AssertForbidden()
	client.ActingAs(&userB).Delete(fmt.Sprintf("/playlists/%s", publicPlaylist.UUID.String())).AssertForbidden()
}

func TestUsersCanCreatePersonalPlaylistWithInitialTracks(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	listener := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &userRole.ID
	})
	tracks := client.CreateMany(2, factories.Track)

	client.ActingAs(&listener).From("/playlists").
		Post("/playlists", url.Values{
			"name": {""},
		}).
		AssertRedirectBackWithErrors("name")

	res := client.ActingAs(&listener).PostJSON("/playlists", map[string]any{
		"name":        "Deep Focus Mix",
		"description": "Synthesized beats for coding.",
		"track_ids":   []int64{tracks[0].ID, tracks[1].ID},
	})

	created, err := model.Query[models.Playlist]().
		WhereEq("name", "Deep Focus Mix").
		First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if created.UserID == nil || *created.UserID != listener.ID || created.IsPublic {
		t.Fatalf("expected personal playlist owned by user %d, got user_id=%v is_public=%v", listener.ID, created.UserID, created.IsPublic)
	}

	res.AssertRedirectToRoute("playlists.show", &created)

	client.AssertDatabaseHas("playlist_track", db.Values{
		"playlist_id": created.ID,
		"track_id":    tracks[0].ID,
		"position":    1,
	})
	client.AssertDatabaseHas("playlist_track", db.Values{
		"playlist_id": created.ID,
		"track_id":    tracks[1].ID,
		"position":    2,
	})
}

func TestUsersHaveFullCRUDOnOwnPlaylists(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	listener := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &userRole.ID
	})
	playlist := client.Create(factories.Playlist, func(p *models.Playlist) {
		p.UserID = &listener.ID
		p.IsPublic = false
	})
	track := client.Create(factories.Track)

	client.ActingAs(&listener).From(fmt.Sprintf("/playlists/%s", playlist.UUID.String())).
		Patch(fmt.Sprintf("/playlists/%s", playlist.UUID.String()), url.Values{
			"name":        {"Renamed Mix"},
			"description": {"Updated notes"},
		}).
		AssertRedirectBack()

	client.AssertDatabaseHas("playlists", db.Values{
		"id":   playlist.ID,
		"name": "Renamed Mix",
	})

	client.ActingAs(&listener).From(fmt.Sprintf("/playlists/%s", playlist.UUID.String())).
		Post(fmt.Sprintf("/playlists/%s/tracks", playlist.UUID.String()), url.Values{
			"track_id": {strconv.FormatInt(track.ID, 10)},
		}).
		AssertRedirectBack()

	client.AssertDatabaseHas("playlist_track", db.Values{
		"playlist_id": playlist.ID,
		"track_id":    track.ID,
	})

	client.ActingAs(&listener).From(fmt.Sprintf("/playlists/%s", playlist.UUID.String())).
		Delete(fmt.Sprintf("/playlists/%s/tracks/%s", playlist.UUID.String(), track.UUID.String())).
		AssertRedirectBack()

	client.AssertDatabaseMissing("playlist_track", db.Values{
		"playlist_id": playlist.ID,
		"track_id":    track.ID,
	})

	client.ActingAs(&listener).Delete(fmt.Sprintf("/playlists/%s", playlist.UUID.String())).
		AssertRedirectToRoute("playlists.index")

	client.AssertModelMissing(&playlist)
}

func TestPlaylistCoverArtUploadAndCaching(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	owner := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	stranger := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })

	cover, _, err := media.GenerateArtworkPNG("playlist-cover-test", "#10b981", 200)
	if err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&owner).From("/playlists").Upload(
		"/playlists",
		url.Values{"name": {"Visual Cover Mix"}},
		webtest.File{Field: "cover_art", Name: "mix-cover.png", Content: cover},
	)

	playlist, err := model.Query[models.Playlist]().WhereEq("name", "Visual Cover Mix").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	wantArtPath := fmt.Sprintf("artworks/playlists/%s.png", playlist.UUID.String())
	if playlist.ArtPath == nil || *playlist.ArtPath != wantArtPath {
		t.Fatalf("expected UUID playlist art path %q, got %v", wantArtPath, playlist.ArtPath)
	}
	client.Disk("local").AssertExists(wantArtPath)

	missRes := client.ActingAs(&owner).
		Get(fmt.Sprintf("/playlists/%s/artwork?size=thumb", playlist.UUID.String())).
		AssertOK().
		AssertHeader("Content-Type", "image/png").
		AssertHeader("X-Artwork-Cache", "MISS").
		AssertHeader("X-Artwork-Dimensions", "96x96")

	img, err := png.Decode(bytes.NewBufferString(missRes.Body))
	if err != nil {
		t.Fatalf("expected valid PNG: %v", err)
	}
	if img.Bounds().Dx() != 96 || img.Bounds().Dy() != 96 {
		t.Fatalf("got %dx%d, want 96x96", img.Bounds().Dx(), img.Bounds().Dy())
	}

	client.ActingAs(&owner).
		Get(fmt.Sprintf("/playlists/%s/artwork?size=thumb", playlist.UUID.String())).
		AssertOK().
		AssertHeader("X-Artwork-Cache", "HIT")

	// Other users cannot view private personal playlist cover art.
	client.ActingAs(&stranger).
		Get(fmt.Sprintf("/playlists/%s/artwork?size=thumb", playlist.UUID.String())).
		AssertNotFound()

	// Deleting playlist cleans up stored cover file.
	client.ActingAs(&owner).
		Delete(fmt.Sprintf("/playlists/%s", playlist.UUID.String())).
		AssertRedirectToRoute("playlists.index")
	client.Disk("local").AssertMissing(wantArtPath)
}

func TestMusicSeederPopulatesTracksGenresAndPublicPlaylists(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))

	client.Seed("music")

	client.AssertDatabaseCount("tracks", 8)
	client.AssertDatabaseCount("playlists", 2)
	client.AssertDatabaseHas("playlists", db.Values{"name": "Late Night Coding", "is_public": true})
	if count, err := model.Query[models.Genre]().Count(client.Context()); err != nil || count < 8 {
		t.Fatalf("expected seeded genres, got count=%d err=%v", count, err)
	}
}

func TestAddToPlaylistViaJSONAndCreateWithMultipartTrackIDs(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	listener := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	trackA := client.Create(factories.Track)
	trackB := client.Create(factories.Track)

	playlist := client.Create(factories.Playlist, func(p *models.Playlist) {
		p.UserID = &listener.ID
		p.IsPublic = false
	})

	// Inertia router.post sends JSON body from "/" (Library/Index).
	client.ActingAs(&listener).From("/").
		PostJSON(fmt.Sprintf("/playlists/%s/tracks", playlist.UUID.String()), map[string]any{
			"track_id": trackA.ID,
		}).
		AssertRedirect("/")

	client.AssertDatabaseHas("playlist_track", db.Values{
		"playlist_id": playlist.ID,
		"track_id":    trackA.ID,
		"position":    1,
	})

	// CreatePlaylistModal sends multipart/form-data with track_ids[] even without cover art.
	client.ActingAs(&listener).From("/").
		Post("/playlists", url.Values{
			"name":        {"Multipart Mix"},
			"track_ids[]": {strconv.FormatInt(trackB.ID, 10)},
		}).
		AssertRedirectContains("/playlists/")

	// Also verify indexed keys track_ids[0] sent by Inertia FormData serialization with a cover image.
	cover, _, err := media.GenerateArtworkPNG("pl-indexed", "#10b981", 120)
	if err != nil {
		t.Fatal(err)
	}
	client.ActingAs(&listener).From("/").Upload(
		"/playlists",
		url.Values{
			"name":         {"Indexed FormData Mix"},
			"track_ids[0]": {strconv.FormatInt(trackA.ID, 10)},
		},
		webtest.File{Field: "cover_art", Name: "cover.png", Content: cover},
	).AssertRedirectContains("/playlists/")

	indexedPl, err := model.Query[models.Playlist]().WhereEq("name", "Indexed FormData Mix").First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	client.AssertDatabaseHas("playlist_track", db.Values{
		"playlist_id": indexedPl.ID,
		"track_id":    trackA.ID,
	})
}
