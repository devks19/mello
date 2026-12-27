package routes

import (
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/controllers/admin"
	"app/controllers/adminartwork"
	"app/controllers/admingenres"
	"app/controllers/adminplaylists"
	"app/controllers/adminrecommendations"
	"app/controllers/adminroles"
	"app/controllers/admintracks"
	"app/controllers/adminusers"
	"app/controllers/artworkprewarms"
	"app/controllers/artworks"
	"app/controllers/playlists"
	"app/controllers/playlisttracks"
	"app/controllers/registrations"
	"app/controllers/sessions"
	"app/controllers/settings"
	"app/controllers/trackplays"
	"app/controllers/tracks"
	"app/controllers/trackstreams"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Middleware(auth.RedirectIfAuthenticated{}).Group(func(guest *routing.Router) {
		guest.Get("/login", sessions.Create).Name("login")
		guest.Post("/login", sessions.Store).Name("login.store")
		guest.Get("/register", registrations.Create).Name("register")
		guest.Post("/register", registrations.Store).Name("register.store")
	})

	route.Middleware(auth.Authenticate{}).Post("/logout", sessions.Destroy).Name("logout")

	route.Get("/", tracks.Index).Name("library.index")
	route.Get("/stream/tracks/{track}", trackstreams.WebShow).Name("tracks.stream").Where("track", routing.UUID)
	route.Post("/tracks/{track}/plays", trackplays.Store).Name("tracks.plays.store").Where("track", routing.UUID)
	route.Post("/tracks/{track}/progress", trackplays.UpdateProgress).Name("tracks.progress.store").Where("track", routing.UUID)

	route.Prefix("/admin").Name("admin.").Middleware(auth.Authenticate{}).Group(func(adminGroup *routing.Router) {
		adminGroup.Get("/", admin.Index).Name("index")
		adminGroup.Get("/uploads", admintracks.Index).Name("uploads.index")
		adminGroup.Post("/tracks", admintracks.Store).Name("tracks.store").Limits(web.Limits{Uploads: 64 << 20})
		adminGroup.Patch("/tracks/{track}", admintracks.Update).Name("tracks.update").Where("track", routing.UUID)
		adminGroup.Delete("/tracks/{track}", admintracks.Destroy).Name("tracks.destroy").Where("track", routing.UUID)

		adminGroup.Get("/genres", admingenres.Index).Name("genres.index")
		adminGroup.Post("/genres", admingenres.Store).Name("genres.store")
		adminGroup.Patch("/genres/{genre}", admingenres.Update).Name("genres.update").Where("genre", routing.Number)
		adminGroup.Delete("/genres/{genre}", admingenres.Destroy).Name("genres.destroy").Where("genre", routing.Number)

		adminGroup.Get("/playlists", adminplaylists.Index).Name("playlists.index")
		adminGroup.Post("/playlists", adminplaylists.Store).Name("playlists.store")
		adminGroup.Patch("/playlists/{playlist}", adminplaylists.Update).Name("playlists.update").Where("playlist", routing.UUID)
		adminGroup.Delete("/playlists/{playlist}", adminplaylists.Destroy).Name("playlists.destroy").Where("playlist", routing.UUID)
		adminGroup.Post("/playlists/{playlist}/tracks", adminplaylists.AddTrack).Name("playlists.tracks.store").Where("playlist", routing.UUID)
		adminGroup.Delete("/playlists/{playlist}/tracks/{track}", adminplaylists.RemoveTrack).Name("playlists.tracks.destroy").Where("playlist", routing.UUID).Where("track", routing.UUID)

		adminGroup.Get("/artwork", adminartwork.Index).Name("artwork.index")
		adminGroup.Post("/artwork/prewarm", artworkprewarms.Store).Name("artwork.prewarm")
		adminGroup.Get("/recommendations", adminrecommendations.Index).Name("recommendations.index")

		adminGroup.Get("/roles", adminroles.Index).Name("roles.index")
		adminGroup.Post("/roles", adminroles.Store).Name("roles.store")
		adminGroup.Patch("/roles/{role}", adminroles.Update).Name("roles.update").Where("role", routing.Number)
		adminGroup.Delete("/roles/{role}", adminroles.Destroy).Name("roles.destroy").Where("role", routing.Number)

		adminGroup.Get("/users", adminusers.Index).Name("users.index")
		adminGroup.Patch("/users/{user}/role", adminusers.UpdateRole).Name("users.role.update").Where("user", routing.Number)
	})

	route.Get("/playlists", playlists.Index).Name("playlists.index")
	route.Get("/playlists/{playlist}", playlists.Show).Name("playlists.show").Where("playlist", routing.UUID)
	route.Get("/playlists/{playlist}/artwork", artworks.ShowPlaylist).Name("playlists.artwork").Where("playlist", routing.UUID)

	route.Middleware(auth.Authenticate{}).Group(func(signedIn *routing.Router) {
		signedIn.Get("/settings", settings.Index).Name("settings.index")
		signedIn.Get("/playlists/liked", playlists.ShowLiked).Name("playlists.liked")

		signedIn.Post("/playlists", playlists.Store).Name("playlists.store")
		signedIn.Patch("/playlists/{playlist}", playlists.Update).Name("playlists.update").Where("playlist", routing.UUID)
		signedIn.Delete("/playlists/{playlist}", playlists.Destroy).Name("playlists.destroy").Where("playlist", routing.UUID)

		signedIn.Post("/playlists/{playlist}/tracks", playlisttracks.Store).Name("playlists.tracks.store").Where("playlist", routing.UUID)
		signedIn.Delete("/playlists/{playlist}/tracks/{track}", playlisttracks.Destroy).Name("playlists.tracks.destroy").Where("playlist", routing.UUID).Where("track", routing.UUID)
	})

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
