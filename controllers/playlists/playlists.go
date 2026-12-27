package playlists

import (
	"fmt"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/queue"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/jobs"
	"app/models"
	"app/policies"
	"app/services"
)

type StorePlaylist struct {
	Name        string      `json:"name"`
	Description *string     `json:"description"`
	TrackIDs    []int64     `json:"track_ids"`
	CoverArt    *web.Upload `json:"cover_art"`
}

func (f *StorePlaylist) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(120)),
		rule.Field(&f.Description, rule.Max(500)),
		rule.Field(&f.TrackIDs, rule.Max(100), rule.Each(model.Exists[models.Track]())),
		rule.Field(&f.CoverArt,
			rule.Image.Message("Cover art must be a valid PNG, JPG, or GIF image."),
			rule.Mimes("png", "jpg", "jpeg", "gif").Message("Cover art must be PNG, JPG, or GIF."),
			rule.Max(10240).Message("Cover art must not exceed 10 MB."),
		),
	)
}

type UpdatePlaylist struct {
	Name        string      `json:"name"`
	Description *string     `json:"description"`
	CoverArt    *web.Upload `json:"cover_art"`
}

func (f *UpdatePlaylist) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Max(120)),
		rule.Field(&f.Description, rule.Max(500)),
		rule.Field(&f.CoverArt,
			rule.Image.Message("Cover art must be a valid PNG, JPG, or GIF image."),
			rule.Mimes("png", "jpg", "jpeg", "gif").Message("Cover art must be PNG, JPG, or GIF."),
			rule.Max(10240).Message("Cover art must not exceed 10 MB."),
		),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.GuestCanRead("playlists.view")); err != nil {
		return web.Fail(err)
	}

	svc := services.From(r).Catalog
	playlists, err := svc.PersonalPlaylistsForUser(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	publicPlaylists, err := svc.PublicPlaylists(r)
	if err != nil {
		return web.Fail(err)
	}

	tracks, err := svc.ListAllTracksOrdered(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Playlists/Index", inertia.Props{
		"playlists":       playlists,
		"publicPlaylists": publicPlaylists,
		"tracks":          tracks,
	})
}

func ShowLiked(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("playlists.view")); err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	svc := services.From(r).Catalog

	likedTracks, err := svc.LikedTracksForUser(r, user)
	if err != nil {
		return web.Fail(err)
	}

	playlists, err := svc.PersonalPlaylistsForUser(r, user)
	if err != nil {
		return web.Fail(err)
	}

	allTracks, err := svc.ListAllTracksOrdered(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Playlists/Show", inertia.Props{
		"playlist": map[string]any{
			"id":           0,
			"uuid":         "liked",
			"name":         "Liked",
			"description":  "Tracks you liked across mello, pinned automatically to the top of your playlists.",
			"is_public":    false,
			"tracks_count": len(likedTracks),
			"tracks":       likedTracks,
		},
		"isVirtualLiked": true,
		"playlists":      playlists,
		"allTracks":      allTracks,
	})
}

func Show(r *web.Request) *web.Response {
	playlist, err := model.Query[models.Playlist]().
		WithCount("tracks").
		WithWhere("tracks", func(q *model.Builder[models.PlaylistTrack]) *model.Builder[models.PlaylistTrack] {
			return q.OrderBy("playlist_track.position").OrderBy("playlist_track.created_at")
		}).
		FromRoute(r)
	if err != nil {
		return web.Fail(err)
	}

	if err := auth.Authorize(r, policies.ViewPlaylist(&playlist)); err != nil {
		return web.Fail(err)
	}

	svc := services.From(r).Catalog
	playlists, err := svc.PersonalPlaylistsForUser(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	allTracks, err := svc.ListAllTracksOrdered(r)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Playlists/Show", inertia.Props{
		"playlist":  playlist,
		"playlists": playlists,
		"allTracks": allTracks,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("playlists.create")); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[StorePlaylist]()
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	playlist, err := services.From(r).Catalog.CreatePlaylist(r, user, form.Name, form.Description, false, form.TrackIDs, form.CoverArt)
	if err != nil {
		return web.Fail(err)
	}
	if user != nil && len(form.TrackIDs) > 0 {
		_, _ = queue.Dispatch(r, jobs.UpdateUserPreferences{UserID: user.ID})
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Created playlist %q.", playlist.Name))
	return web.RedirectRoute("playlists.show", &playlist)
}

func Update(r *web.Request) *web.Response {
	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := auth.Authorize(r, policies.UpdatePlaylist(&playlist)); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UpdatePlaylist]()
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Catalog.UpdatePlaylist(r, &playlist, form.Name, form.Description, form.CoverArt); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", "Playlist updated.")
	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := auth.Authorize(r, policies.DeletePlaylist(&playlist)); err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Catalog.DeletePlaylist(r, &playlist); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Deleted playlist %q.", playlist.Name))
	return web.RedirectRoute("playlists.index")
}
