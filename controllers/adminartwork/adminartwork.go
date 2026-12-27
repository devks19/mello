package adminartwork

import (
	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/models"
	"app/policies"
	"app/services"
)

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("artwork.manage")); err != nil {
		return web.Fail(err)
	}

	tracks, playlists, err := services.From(r).Admin.ArtworkData(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Admin/Artwork", inertia.Props{
		"tracks":    tracks,
		"playlists": playlists,
	})
}
