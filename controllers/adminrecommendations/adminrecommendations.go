package adminrecommendations

import (
	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/policies"
	"app/services"
)

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("admin.access")); err != nil {
		return web.Fail(err)
	}

	svc := services.From(r)
	summary, err := svc.Analytics.Summarize(r)
	if err != nil {
		return web.Fail(err)
	}

	report, err := svc.Analytics.PerformanceReport(r, 5)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Admin/Recommendations", inertia.Props{
		"metrics": summary,
		"report":  report,
	})
}
