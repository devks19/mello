package trackplays

import (
	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
	"app/policies"
	"app/services"
)

type UpdateProgressForm struct {
	PositionSeconds float64 `json:"position_seconds"`
}

func (f *UpdateProgressForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.PositionSeconds, rule.Min(0.0), rule.Max(86400.0)),
	)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.GuestCanRead("tracks.stream")); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	count, counted, err := services.From(r).Catalog.RecordPlay(r, &track, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{
		"id":         track.ID,
		"uuid":       track.UUID,
		"play_count": count,
		"counted":    counted,
	})
}

func UpdateProgress(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.GuestCanRead("tracks.stream")); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UpdateProgressForm]()
	if err != nil {
		return web.Fail(err)
	}

	pos, persisted, err := services.From(r).Catalog.UpdateProgress(r, &track, models.CurrentUser(r), form.PositionSeconds)
	if err != nil {
		return web.Fail(err)
	}

	return web.JSON(map[string]any{
		"id":               track.ID,
		"uuid":             track.UUID,
		"position_seconds": pos,
		"persisted":        persisted,
	})
}
