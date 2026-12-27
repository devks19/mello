package tracks

import (
	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/models"
	"app/policies"
	"app/services"
)

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.GuestCanRead("library.view")); err != nil {
		return web.Fail(err)
	}

	tracks, playlists, publicPlaylists, genres, lastPlayed, err := services.From(r).Catalog.LibraryData(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Library/Index", inertia.Props{
		"tracks":          tracks,
		"playlists":       playlists,
		"publicPlaylists": publicPlaylists,
		"genres":          genres,
		"lastPlayed":      lastPlayed,
	})
}
