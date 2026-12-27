package artworks

import (
	"fmt"
	"net/http"
	"strconv"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/entity"
	"app/models"
	"app/policies"
	"app/services"
)

func Show(r *web.Request) *web.Response {
	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	art, hit, err := services.From(r).Media.GetCachedArtwork(r, track, r.URL.Query().Get("size"))
	if err != nil {
		return web.Fail(err)
	}

	return respondArtwork(r, art, hit, "public, max-age=86400, immutable")
}

func ShowPlaylist(r *web.Request) *web.Response {
	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := auth.Authorize(r, policies.ViewPlaylist(&playlist)); err != nil {
		return web.Fail(err)
	}

	art, hit, err := services.From(r).Media.GetCachedPlaylistArtwork(r, playlist, r.URL.Query().Get("size"))
	if err != nil {
		return web.Fail(err)
	}

	cacheControl := "private, max-age=86400, immutable"
	if playlist.IsPublic {
		cacheControl = "public, max-age=86400, immutable"
	}

	return respondArtwork(r, art, hit, cacheControl)
}

func respondArtwork(r *web.Request, art entity.CachedArtwork, hit bool, cacheControl string) *web.Response {
	cacheStatus := "MISS"
	if hit {
		cacheStatus = "HIT"
	}

	dims := fmt.Sprintf("%dx%d", art.Size, art.Size)
	if match := strings.TrimSpace(r.Header.Get("If-None-Match")); match != "" && match == art.ETag {
		return web.NoContent().
			WithStatus(http.StatusNotModified).
			WithHeader("ETag", art.ETag).
			WithHeader("Cache-Control", cacheControl).
			WithHeader("X-Artwork-Cache", cacheStatus).
			WithHeader("X-Artwork-Variant", art.Variant).
			WithHeader("X-Artwork-Dimensions", dims)
	}

	res := web.Text("").
		WithHeader("Content-Type", "image/png").
		WithHeader("ETag", art.ETag).
		WithHeader("Cache-Control", cacheControl).
		WithHeader("X-Artwork-Cache", cacheStatus).
		WithHeader("X-Artwork-Variant", art.Variant).
		WithHeader("X-Artwork-Dimensions", dims).
		WithHeader("X-Artwork-Bytes", strconv.Itoa(art.Bytes))
	res.Body = art.Data

	return res
}
