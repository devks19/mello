package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"

	"app/database/factories"
	"app/models"
	"app/services"
	"app/tests"
)

func TestLibraryPageRendersTracksAndPublicAndPersonalPlaylists(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	user := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &userRole.ID
	})

	tracks := client.CreateMany(3, factories.Track)
	publicPlaylist := client.Create(factories.Playlist, func(p *models.Playlist) {
		p.IsPublic = true
	})
	personalPlaylist := client.Create(factories.Playlist, func(p *models.Playlist) {
		p.UserID = &user.ID
		p.IsPublic = false
	})

	if err := model.AttachWith(client.Context(), &publicPlaylist, map[int64]db.Values{
		tracks[0].ID: {"position": 1},
	}, "tracks"); err != nil {
		t.Fatal(err)
	}
	if err := model.AttachWith(client.Context(), &personalPlaylist, map[int64]db.Values{
		tracks[1].ID: {"position": 1},
	}, "tracks"); err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&user).Get("/").
		AssertOK().
		AssertInertia("Library/Index").
		AssertPropCount("tracks", 3).
		AssertPropCount("publicPlaylists", 1).
		AssertPropCount("playlists", 1)
}

func TestTrackPlayCountCountsOncePerUser(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	userA := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	userB := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	track := client.Create(factories.Track)

	// Guest play does not inflate unique per-user count.
	client.PostJSON(fmt.Sprintf("/tracks/%s/plays", track.UUID.String()), nil).
		AssertOK().
		AssertJSON(map[string]any{
			"id":         track.ID,
			"uuid":       track.UUID.String(),
			"play_count": 0,
			"counted":    false,
		})

	// User A first play counts as 1.
	client.ActingAs(&userA).PostJSON(fmt.Sprintf("/tracks/%s/plays", track.UUID.String()), nil).
		AssertOK().
		AssertJSON(map[string]any{
			"id":         track.ID,
			"uuid":       track.UUID.String(),
			"play_count": 1,
			"counted":    true,
		})

	// User A replaying multiple times stays at 1.
	client.ActingAs(&userA).PostJSON(fmt.Sprintf("/tracks/%s/plays", track.UUID.String()), nil).
		AssertOK().
		AssertJSON(map[string]any{
			"id":         track.ID,
			"uuid":       track.UUID.String(),
			"play_count": 1,
			"counted":    false,
		})

	// Different user playing counts as 2.
	client.ActingAs(&userB).PostJSON(fmt.Sprintf("/tracks/%s/plays", track.UUID.String()), nil).
		AssertOK().
		AssertJSON(map[string]any{
			"id":         track.ID,
			"uuid":       track.UUID.String(),
			"play_count": 2,
			"counted":    true,
		})

	client.AssertDatabaseHas("tracks", db.Values{
		"id":         track.ID,
		"play_count": 2,
	})
}

func TestUserPlaybackProgressPersistsContinueListeningState(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	userA := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	userB := client.Create(factories.User, func(u *models.User) { u.RoleID = &userRole.ID })
	tracks := client.CreateMany(2, factories.Track)

	client.ActingAs(&userA).
		PostJSON(fmt.Sprintf("/tracks/%s/progress", tracks[1].UUID.String()), map[string]any{
			"position_seconds": 4.25,
		}).
		AssertOK().
		AssertJSON(map[string]any{
			"id":               tracks[1].ID,
			"uuid":             tracks[1].UUID.String(),
			"position_seconds": 4.25,
			"persisted":        true,
		})

	client.ActingAs(&userA).Get("/").
		AssertOK().
		AssertInertia("Library/Index").
		AssertProp("lastPlayed.track.uuid", tracks[1].UUID.String()).
		AssertProp("lastPlayed.position_seconds", 4.25)

	// Another user has independent resume state.
	client.ActingAs(&userB).Get("/").
		AssertOK().
		AssertProp("lastPlayed", nil)
}
