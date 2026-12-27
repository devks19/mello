package seeders

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/models"
	"app/services"
)

var All = []laravel.Seeder{
	{Name: "database", Run: database, WithoutEvents: true},
	{Name: "music", Run: music, WithoutEvents: true},
}

func database(ctx context.Context) error {
	svc := services.From(ctx)
	if err := svc.RBAC.EnsureSeeded(ctx); err != nil {
		return err
	}
	if err := svc.Catalog.EnsureGenresSeeded(ctx); err != nil {
		return err
	}

	passwordHash, err := hash.Make(ctx, "password")
	if err != nil {
		return err
	}

	accounts := []struct {
		name  string
		email string
		slug  string
	}{
		{name: "mello Admin", email: "admin@pulsewave.test", slug: "admin"},
		{name: "Catalog Moderator", email: "moderator@pulsewave.test", slug: "moderator"},
		{name: "Normal Listener", email: "user@pulsewave.test", slug: "user"},
		{name: "Test User", email: "test@example.com", slug: "user"},
	}

	for _, acc := range accounts {
		role, err := svc.RBAC.FindRoleBySlug(ctx, acc.slug)
		if err != nil {
			return err
		}
		exists, err := model.Query[models.User]().WhereEq("email", acc.email).Exists(ctx)
		if err != nil {
			return err
		}
		if exists {
			continue
		}

		user := models.User{
			Name:     acc.name,
			Email:    acc.email,
			Password: passwordHash,
		}
		if role != nil {
			user.RoleID = &role.ID
		}
		if err := model.Create(ctx, &user); err != nil {
			return err
		}
	}

	return nil
}
