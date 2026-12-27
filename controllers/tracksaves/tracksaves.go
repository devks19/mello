package tracksaves

import (
	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/queue"
	"go.laravel.com/web"

	"app/controllers/apiresp"
	"app/jobs"
	"app/models"
	"app/policies"
	"app/services"
)

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("library.view")); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	item, changed, err := services.From(r).Listening.SaveTrack(r, user, track)
	if err != nil {
		return web.Fail(err)
	}
	if changed {
		_, _ = queue.Dispatch(r, jobs.UpdateUserPreferences{UserID: user.ID})
	}

	return apiresp.OK("Track saved to library.", map[string]any{
		"track_uuid": track.UUID,
		"is_saved":   item.IsSaved,
		"changed":    changed,
	})
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("library.view")); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	item, changed, err := services.From(r).Listening.UnsaveTrack(r, user, track)
	if err != nil {
		return web.Fail(err)
	}
	if changed {
		_, _ = queue.Dispatch(r, jobs.UpdateUserPreferences{UserID: user.ID})
	}

	return apiresp.OK("Track removed from library.", map[string]any{
		"track_uuid": track.UUID,
		"is_saved":   item.IsSaved,
		"changed":    changed,
	})
}
