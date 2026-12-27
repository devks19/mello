package similartracks

import (
	"net/http"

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

type SimilarQuery struct {
	Cursor string `json:"cursor"`
	Limit  int    `json:"limit"`
}

func (f *SimilarQuery) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Cursor, rule.Max(256)),
		rule.Field(&f.Limit, rule.Min(0), rule.Max(50)),
	)
}

func Show(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.GuestCanRead("library.view")); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}
	if !track.IsPublished {
		return apiresp.Error(http.StatusNotFound, "Track is unavailable.", nil)
	}

	query := SimilarQuery{Limit: services.From(r).Config.DefaultPageSize}
	if err := r.QueryInto(&query); err != nil {
		return web.Fail(err)
	}

	page, err := services.From(r).ContentSimilarity.GetSimilarTracks(r, track, models.CurrentUser(r), query.Cursor, query.Limit)
	if err != nil {
		return apiresp.FailServiceErr(err)
	}

	return apiresp.OK("Similar tracks fetched successfully.", page)
}
