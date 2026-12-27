package adminusers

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

type UpdateUserRole struct {
	RoleID int64 `json:"role_id"`
}

func (f *UpdateUserRole) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.RoleID, rule.Required, model.Exists[models.Role]()),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("roles.view")); err != nil {
		return web.Fail(err)
	}

	users, roles, playlists, err := services.From(r).Admin.UsersData(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Admin/Users", inertia.Props{
		"users":     users,
		"roles":     roles,
		"playlists": playlists,
	})
}

func UpdateRole(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("roles.manage")); err != nil {
		return web.Fail(err)
	}

	targetUser, err := model.FromRoute[models.User](r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UpdateUserRole]()
	if err != nil {
		return web.Fail(err)
	}

	role, err := services.From(r).RBAC.AssignUserRole(r, &targetUser, models.CurrentUser(r), form.RoleID)
	if err != nil {
		return apiresp.FailServiceErr(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Assigned %s to %q role.", targetUser.Name, role.Name))
	return web.Back()
}
