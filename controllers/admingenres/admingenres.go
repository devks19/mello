package admingenres

import (
	"fmt"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/controllers/apiresp"
	"app/models"
	"app/policies"
	"app/services"
)

type StoreGenre struct {
	Name        string `json:"name"`
	Description string `json:"description"`
}

func (f *StoreGenre) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Min(2), rule.Max(60), model.Unique[models.Genre]()),
		rule.Field(&f.Description, rule.Max(255)),
	)
}

type UpdateGenre struct {
	Name        string `json:"name"`
	Description string `json:"description"`
}

func (f *UpdateGenre) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Min(2), rule.Max(60)),
		rule.Field(&f.Description, rule.Max(255)),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasAnyPermission("genres.manage", "tracks.upload")); err != nil {
		return web.Fail(err)
	}

	genres, trackCounts, playlists, err := services.From(r).Admin.GenresData(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Admin/Genres", inertia.Props{
		"genres":      genres,
		"trackCounts": trackCounts,
		"playlists":   playlists,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("genres.manage")); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[StoreGenre]()
	if err != nil {
		return web.Fail(err)
	}

	genre, err := services.From(r).Catalog.CreateGenre(r, form.Name, form.Description)
	if err != nil {
		return apiresp.FailServiceErr(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Added genre %q.", genre.Name))
	return web.RedirectRoute("admin.genres.index")
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("genres.manage")); err != nil {
		return web.Fail(err)
	}

	genre, err := model.FromRoute[models.Genre](r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UpdateGenre]()
	if err != nil {
		return web.Fail(err)
	}

	updatedName, err := services.From(r).Catalog.UpdateGenre(r, &genre, form.Name, form.Description)
	if err != nil {
		return apiresp.FailServiceErr(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Updated genre %q.", updatedName))
	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("genres.manage")); err != nil {
		return web.Fail(err)
	}

	genre, err := model.FromRoute[models.Genre](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Catalog.DeleteGenre(r, &genre); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Removed genre %q.", genre.Name))
	return web.Back()
}
