package policies

import (
	"context"
	"slices"

	"go.laravel.com/auth"

	"app/entity"
	"app/models"
	"app/services"
)

func HasPermission(perm string) auth.Ability[models.User] {
	return func(ctx context.Context, user *models.User) error {
		allowed, err := services.From(ctx).RBAC.UserHasPermission(ctx, user, perm)
		if err != nil {
			return err
		}
		return auth.Allow(allowed)
	}
}

func HasAnyPermission(perms ...string) auth.Ability[models.User] {
	return func(ctx context.Context, user *models.User) error {
		allowed, err := services.From(ctx).RBAC.UserHasAnyPermission(ctx, user, perms...)
		if err != nil {
			return err
		}
		return auth.Allow(allowed)
	}
}

// GuestCanRead allows guests to read public catalog views while enforcing customized role permissions for signed-in users.
func GuestCanRead(perm string) auth.GuestAbility[models.User] {
	return func(ctx context.Context, user *models.User) error {
		if user == nil {
			return auth.Allow(slices.Contains(entity.GuestPermissions, perm))
		}
		allowed, err := services.From(ctx).RBAC.UserHasPermission(ctx, user, perm)
		if err != nil {
			return err
		}
		return auth.Allow(allowed)
	}
}
