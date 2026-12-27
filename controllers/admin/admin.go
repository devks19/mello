package admin

import (
	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/models"
	"app/policies"
	"app/services"
)

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("admin.access")); err != nil {
		return web.Fail(err)
	}

	tracks, playlists, stats, err := services.From(r).Admin.DashboardData(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Admin/Index", inertia.Props{
		"playlists": playlists,
		"tracks":    tracks,
		"stats":     stats,
	})
}
