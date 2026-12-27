package adminplaylists

import (
	"fmt"
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
	"app/policies"
	"app/services"
)

type StorePublicPlaylist struct {
	Name        string      `json:"name"`
	Description *string     `json:"description"`
	TrackIDs    []int64     `json:"track_ids"`
	CoverArt    *web.Upload `json:"cover_art"`
}

func (f *StorePublicPlaylist) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Min(2), rule.Max(120)),
		rule.Field(&f.Description, rule.Max(500)),
		rule.Field(&f.TrackIDs, rule.Max(100), rule.Each(model.Exists[models.Track]())),
		rule.Field(&f.CoverArt,
			rule.Image.Message("Cover art must be a valid PNG, JPG, or GIF image."),
			rule.Mimes("png", "jpg", "jpeg", "gif").Message("Cover art must be PNG, JPG, or GIF."),
			rule.Max(10240).Message("Cover art must not exceed 10 MB."),
		),
	)
}

type UpdatePublicPlaylist struct {
	Name        string      `json:"name"`
	Description *string     `json:"description"`
	CoverArt    *web.Upload `json:"cover_art"`
}

func (f *UpdatePublicPlaylist) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Min(2), rule.Max(120)),
		rule.Field(&f.Description, rule.Max(500)),
		rule.Field(&f.CoverArt,
			rule.Image.Message("Cover art must be a valid PNG, JPG, or GIF image."),
			rule.Mimes("png", "jpg", "jpeg", "gif").Message("Cover art must be PNG, JPG, or GIF."),
			rule.Max(10240).Message("Cover art must not exceed 10 MB."),
		),
	)
}

type AddTrackForm struct {
	TrackID int64 `json:"track_id"`
}

func (f *AddTrackForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.TrackID, rule.Required, model.Exists[models.Track]()),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("public_playlists.manage")); err != nil {
		return web.Fail(err)
	}

	publicPlaylists, tracks, personalPlaylists, err := services.From(r).Admin.PublicPlaylistsData(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Admin/Playlists", inertia.Props{
		"publicPlaylists": publicPlaylists,
		"tracks":          tracks,
		"playlists":       personalPlaylists,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("public_playlists.manage")); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[StorePublicPlaylist]()
	if err != nil {
		return web.Fail(err)
	}

	playlist, err := services.From(r).Catalog.CreatePlaylist(r, models.CurrentUser(r), form.Name, form.Description, true, form.TrackIDs, form.CoverArt)
	if err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Published For You playlist %q to Home Feed.", playlist.Name))
	return web.RedirectRoute("admin.playlists.index")
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("public_playlists.manage")); err != nil {
		return web.Fail(err)
	}

	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}
	if !playlist.IsPublic {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[UpdatePublicPlaylist]()
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Catalog.UpdatePlaylist(r, &playlist, form.Name, form.Description, form.CoverArt); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Updated For You playlist %q.", form.Name))
	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("public_playlists.manage")); err != nil {
		return web.Fail(err)
	}

	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}
	if !playlist.IsPublic {
		return web.Abort(http.StatusNotFound)
	}

	if err := services.From(r).Catalog.DeletePlaylist(r, &playlist); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Deleted For You playlist %q.", playlist.Name))
	return web.Back()
}

func AddTrack(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("public_playlists.manage")); err != nil {
		return web.Fail(err)
	}

	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}
	if !playlist.IsPublic {
		return web.Abort(http.StatusNotFound)
	}

	form, err := r.Validate[AddTrackForm]()
	if err != nil {
		return web.Fail(err)
	}

	added, err := services.From(r).Catalog.AddTrackToPlaylist(r, &playlist, form.TrackID)
	if err != nil {
		return web.Fail(err)
	}
	if !added {
		inertia.Flash(r, "toast", "Track is already in this public playlist.")
		return web.Back()
	}

	inertia.Flash(r, "toast", "Added track to public playlist.")
	return web.Back()
}

func RemoveTrack(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("public_playlists.manage")); err != nil {
		return web.Fail(err)
	}

	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}
	if !playlist.IsPublic {
		return web.Abort(http.StatusNotFound)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Catalog.RemoveTrackFromPlaylist(r, &playlist, track.ID); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", "Removed track from public playlist.")
	return web.Back()
}
