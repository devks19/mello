package settings

import (
	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/models"
	"app/policies"
	"app/services"
)

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("library.view")); err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	if user != nil {
		if isAdmin, _ := services.From(r).RBAC.UserHasPermission(r, user, "admin.access"); isAdmin {
			return web.RedirectRoute("admin.index")
		}
	}

	svc := services.From(r).Catalog
	genres, err := svc.ListGenreNames(r)
	if err != nil {
		return web.Fail(err)
	}

	playlists, err := svc.PersonalPlaylistsForUser(r, user)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Settings/Index", inertia.Props{
		"genres":    genres,
		"playlists": playlists,
	})
}
