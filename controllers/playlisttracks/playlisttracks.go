package playlisttracks

import (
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

type StorePlaylistTrack struct {
	TrackID int64 `json:"track_id"`
}

func (f *StorePlaylistTrack) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.TrackID, rule.Required, model.Exists[models.Track]()),
	)
}

func Store(r *web.Request) *web.Response {
	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := auth.Authorize(r, policies.UpdatePlaylist(&playlist)); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[StorePlaylistTrack]()
	if err != nil {
		return web.Fail(err)
	}

	added, err := services.From(r).Catalog.AddTrackToPlaylist(r, &playlist, form.TrackID)
	if err != nil {
		return web.Fail(err)
	}
	if !added {
		inertia.Flash(r, "toast", "Track is already in this playlist.")
		return web.Back()
	}

	if !playlist.IsPublic && playlist.UserID != nil {
		_, _ = queue.Dispatch(r, jobs.UpdateUserPreferences{UserID: *playlist.UserID})
	}

	inertia.Flash(r, "toast", "Track added to playlist.")
	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	playlist, err := model.FromRoute[models.Playlist](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := auth.Authorize(r, policies.UpdatePlaylist(&playlist)); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Catalog.RemoveTrackFromPlaylist(r, &playlist, track.ID); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", "Track removed from playlist.")
	return web.Back()
}
