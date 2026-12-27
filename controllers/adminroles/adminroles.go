package adminroles

import (
	"fmt"
	"strings"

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

type StoreRole struct {
	Name          string  `json:"name"`
	Slug          string  `json:"slug"`
	Description   string  `json:"description"`
	PermissionIDs []int64 `json:"permission_ids"`
}

func (f *StoreRole) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Min(2), rule.Max(80), model.Unique[models.Role]()),
		rule.Field(&f.Slug, rule.Regex(`^[a-z0-9_-]*$`).Message("Slug may only contain lowercase letters, numbers, hyphens, and underscores."), rule.Max(80)),
		rule.Field(&f.Description, rule.Max(255)),
		rule.Field(&f.PermissionIDs, rule.Max(100), rule.Each(model.Exists[models.Permission]())),
	)
}

type UpdateRole struct {
	Name          string  `json:"name"`
	Description   string  `json:"description"`
	PermissionIDs []int64 `json:"permission_ids"`
}

func (f *UpdateRole) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Name, rule.Required, rule.Min(2), rule.Max(80)),
		rule.Field(&f.Description, rule.Max(255)),
		rule.Field(&f.PermissionIDs, rule.Max(100), rule.Each(model.Exists[models.Permission]())),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("roles.view")); err != nil {
		return web.Fail(err)
	}

	roles, permissions, playlists, err := services.From(r).Admin.RolesData(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Admin/Roles", inertia.Props{
		"roles":       roles,
		"permissions": permissions,
		"playlists":   playlists,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("roles.manage")); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[StoreRole]()
	if err != nil {
		return web.Fail(err)
	}

	role, err := services.From(r).RBAC.CreateRole(r, form.Name, form.Slug, form.Description, form.PermissionIDs)
	if err != nil {
		return apiresp.FailServiceErr(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Created role %q.", role.Name))
	return web.Back()
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("roles.manage")); err != nil {
		return web.Fail(err)
	}

	role, err := model.FromRoute[models.Role](r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UpdateRole]()
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).RBAC.UpdateRole(r, &role, models.CurrentUser(r), form.Name, form.Description, form.PermissionIDs); err != nil {
		return apiresp.FailServiceErr(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Saved permissions for %q.", strings.TrimSpace(form.Name)))
	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("roles.manage")); err != nil {
		return web.Fail(err)
	}

	role, err := model.FromRoute[models.Role](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).RBAC.DeleteRole(r, &role); err != nil {
		return apiresp.FailServiceErr(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Deleted role %q.", role.Name))
	return web.Back()
}
