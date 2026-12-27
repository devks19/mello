package recommendationanalytics

import (
	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/controllers/apiresp"
	"app/models"
	"app/policies"
	"app/services"
)

type ClickForm struct {
	Source string `json:"source"`
}

func (f *ClickForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Source, rule.Max(32)),
	)
}

func Show(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasAnyPermission("admin.access", "stream_lab.view")); err != nil {
		return web.Fail(err)
	}

	summary, err := services.From(r).Analytics.Summarize(r)
	if err != nil {
		return web.Fail(err)
	}

	return apiresp.OK("Recommendation analytics summarized successfully.", map[string]any{
		"metrics": summary,
	})
}

func RecordClick(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("library.view")); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	var form ClickForm
	if err := r.ValidateInto(&form); err != nil {
		return web.Fail(err)
	}
	source := form.Source
	if source == "" {
		source = "home_feed"
	}

	var uid *int64
	if user := models.CurrentUser(r); user != nil {
		uid = &user.ID
	}
	if err := services.From(r).Analytics.RecordEvent(r, uid, track.ID, "click", 0, 0, source); err != nil {
		return web.Fail(err)
	}

	return apiresp.OK("Recommendation click recorded.", map[string]any{
		"track_uuid": track.UUID,
	})
}
