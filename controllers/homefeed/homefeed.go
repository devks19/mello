package homefeed

import (
	"go.laravel.com/auth"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/controllers/apiresp"
	"app/models"
	"app/policies"
	"app/services"
)

type HomeFeedQuery struct {
	Cursor string `json:"cursor"`
	Limit  int    `json:"limit"`
}

func (f *HomeFeedQuery) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Cursor, rule.Max(256)),
		rule.Field(&f.Limit, rule.Min(0), rule.Max(50)),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("library.view")); err != nil {
		return web.Fail(err)
	}

	svc := services.From(r)
	query := HomeFeedQuery{Limit: svc.Config.DefaultPageSize}
	if err := r.QueryInto(&query); err != nil {
		return web.Fail(err)
	}

	page, err := svc.Engine.GetHomeFeed(r, models.CurrentUser(r), query.Cursor, query.Limit)
	if err != nil {
		return apiresp.FailServiceErr(err)
	}

	return apiresp.OK("Recommendations fetched successfully.", page)
}
