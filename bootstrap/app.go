package bootstrap

import (
	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/inertia"
	"go.laravel.com/middleware"
	"go.laravel.com/web"

	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/jobs"
	"app/listeners"
	"app/models"
	"app/resources"
	"app/routes"
	"app/services"
)

func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:      routes.Web,
			API:      routes.API,
			Channels: routes.Channels,
			Health:   "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			m.Web.Append(auth.Session[models.User]{})

			for _, mw := range m.Web {
				switch mw.(type) {
				case middleware.EncryptCookies, middleware.StartSession:
					m.API.Append(mw)
				}
			}
			m.API.Append(auth.Session[models.User]{})

			m.Web.Append(inertia.Middleware{
				Share:     share,
				ErrorPage: "Error",
			})
		},
		Views: resources.Views,

		Drivers:    []db.Driver{postgres.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,

		Commands:  commands.All,
		Schedule:  commands.Schedule,
		Listeners: listeners.All,
		Jobs:      jobs.All,

		Services: laravel.BuildServices(services.New),
	}
}

func share(r *web.Request) (inertia.Props, error) {
	user := models.CurrentUser(r)
	role, permissions, err := services.From(r).RBAC.ResolveUserAuthContext(r, user)
	if err != nil {
		return nil, err
	}

	var roleSummary map[string]any
	if role != nil {
		roleSummary = map[string]any{
			"id":        role.ID,
			"name":      role.Name,
			"slug":      role.Slug,
			"is_system": role.IsSystem,
		}
	}

	return inertia.Props{
		"name":             config.From(r).App.Name,
		"status":           r.Session().Get("status"),
		"auth.user":        user,
		"auth.role":        roleSummary,
		"auth.permissions": permissions,
	}, nil
}
