package usertaste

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

type OnboardingGenresForm struct {
	Genres []string `json:"genres"`
}

func (f *OnboardingGenresForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Genres, rule.Max(20), rule.Each(rule.Min(2), rule.Max(60))),
	)
}

func Show(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("library.view")); err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	profile, err := services.From(r).UserTaste.GetTasteProfile(r, user)
	if err != nil {
		return web.Fail(err)
	}

	return apiresp.OK("Taste profile fetched successfully.", map[string]any{
		"taste": profile,
	})
}

func UpdateOnboardingGenres(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("library.view")); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[OnboardingGenresForm]()
	if err != nil {
		return web.Fail(err)
	}

	user := models.CurrentUser(r)
	genres, err := services.From(r).UserTaste.UpdateOnboardingGenres(r, user, form.Genres)
	if err != nil {
		return web.Fail(err)
	}

	return apiresp.OK("Onboarding genres updated.", map[string]any{
		"onboarding_genres": genres,
	})
}
