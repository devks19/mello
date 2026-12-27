package artworkprewarms

import (
	"go.laravel.com/auth"
	"go.laravel.com/web"

	"app/policies"
	"app/services"
)

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasAnyPermission("artwork.prewarm", "stream_lab.view")); err != nil {
		return web.Fail(err)
	}

	svc := services.From(r)
	tracks, err := svc.Catalog.ListAllTracksOrdered(r)
	if err != nil {
		return web.Fail(err)
	}

	hits, generated, err := svc.Media.PrewarmArtwork(r, tracks)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{
		"hits":           hits,
		"generated":      generated,
		"total_variants": len(tracks) * 2,
	})
}
