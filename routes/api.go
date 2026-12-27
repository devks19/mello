package routes

import (
	laravel "go.laravel.com"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/controllers/apiresp"
	"app/controllers/artworks"
	"app/controllers/homefeed"
	"app/controllers/listeningevents"
	"app/controllers/recommendationanalytics"
	"app/controllers/similartracks"
	"app/controllers/tracklikes"
	"app/controllers/tracksaves"
	"app/controllers/trackstreams"
	"app/controllers/usertaste"
)

func API(route *routing.Router, cfg *config.Config) {
	route.Get("/version", version)

	route.Get("/tracks/{track}/stream", trackstreams.Show).Name("api.tracks.stream").Where("track", routing.UUID)
	route.Get("/tracks/{track}/artwork", artworks.Show).Name("api.tracks.artwork").Where("track", routing.UUID)
	route.Get("/tracks/{track}/similar", similartracks.Show).Name("api.tracks.similar").Where("track", routing.UUID)
	route.Get("/playlists/{playlist}/artwork", artworks.ShowPlaylist).Name("api.playlists.artwork").Where("playlist", routing.UUID)

	route.Middleware(web.MiddlewareFunc(apiresp.RequireAPIAuth)).Group(func(authed *routing.Router) {
		authed.Get("/home/feed", homefeed.Index).Name("api.home.feed")
		authed.Post("/listening-events", listeningevents.Store).Name("api.listening_events.store")
		authed.Post("/tracks/{track}/like", tracklikes.Store).Name("api.tracks.like").Where("track", routing.UUID)
		authed.Delete("/tracks/{track}/like", tracklikes.Destroy).Name("api.tracks.unlike").Where("track", routing.UUID)
		authed.Post("/tracks/{track}/save", tracksaves.Store).Name("api.tracks.save").Where("track", routing.UUID)
		authed.Delete("/tracks/{track}/save", tracksaves.Destroy).Name("api.tracks.unsave").Where("track", routing.UUID)
		authed.Get("/users/me/taste", usertaste.Show).Name("api.users.taste.show")
		authed.Put("/users/me/onboarding-genres", usertaste.UpdateOnboardingGenres).Name("api.users.onboarding_genres.update")
		authed.Post("/recommendations/tracks/{track}/click", recommendationanalytics.RecordClick).Name("api.recommendations.click").Where("track", routing.UUID)
		authed.Get("/recommendations/analytics", recommendationanalytics.Show).Name("api.recommendations.analytics")
	})
}

func version(*web.Request) *web.Response {
	return web.JSON(map[string]string{"laravel": laravel.Version})
}
