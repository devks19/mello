package feature_test

import (
	"fmt"
	"net/http"
	"net/url"
	"slices"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/laraveltest"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/database/factories"
	"app/entity"
	"app/models"
	"app/services"
	"app/tests"
)

func TestAuthenticationLoginRegisterAndLogoutFlow(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	client.Seed("database")

	client.Get("/login").AssertOK().AssertInertia("Auth/Login")
	client.Get("/register").AssertOK().AssertInertia("Auth/Register")

	client.From("/login").Post("/login", url.Values{
		"email":    {"admin@pulsewave.test"},
		"password": {"wrong-password"},
	}).AssertRedirectBackWithErrors("email")

	client.From("/login").Post("/login", url.Values{
		"email":    {"admin@pulsewave.test"},
		"password": {"password"},
	}).AssertRedirect("/")

	client.Get("/admin").AssertOK().AssertInertia("Admin/Index")

	client.Post("/logout", url.Values{}).AssertRedirect("/")
	client.Get("/admin").AssertRedirect("/login")

	// Register creates a new User-role account and logs them in.
	client.Post("/register", url.Values{
		"name":                  {"New Listener"},
		"email":                 {"listener@example.com"},
		"password":              {"secret1234"},
		"password_confirmation": {"secret1234"},
	}).AssertRedirect("/")

	client.Get("/admin").AssertForbidden()
}

func TestModeratorAndNormalUserHaveAdminSettingsAndStreamLabHiddenAndBlocked(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	client.Seed("database")
	track := client.Create(factories.Track)
	publicPlaylist := client.Create(factories.Playlist, func(p *models.Playlist) {
		p.IsPublic = true
	})

	admin, _ := model.Query[models.User]().WhereEq("email", "admin@pulsewave.test").First(client.Context())
	mod, _ := model.Query[models.User]().WhereEq("email", "moderator@pulsewave.test").First(client.Context())
	normalUser, _ := model.Query[models.User]().WhereEq("email", "user@pulsewave.test").First(client.Context())

	// Admin has access to all modules including Admin Settings & Stream Lab.
	client.ActingAs(&admin).Get("/").
		AssertOK().
		AssertInertia("Library/Index").
		AssertProp("auth.role.slug", "admin").
		AssertPropCount("auth.permissions", len(entity.PermissionCatalog))

	client.ActingAs(&admin).Get("/admin").AssertOK()
	client.ActingAs(&admin).Get("/admin/uploads").AssertOK()
	client.ActingAs(&admin).Get("/admin/artwork").AssertOK()
	client.ActingAs(&admin).Get("/admin/roles").AssertOK()
	client.ActingAs(&admin).Get("/admin/users").AssertOK()
	client.ActingAs(&admin).Get("/admin/genres").AssertOK()
	client.ActingAs(&admin).Get("/admin/playlists").AssertOK()

	// Moderator can access library and full playlist moderation, but Admin Settings & Stream Lab are hidden + 403.
	client.ActingAs(&mod).Get("/").
		AssertOK().
		AssertProp("auth.role.slug", "moderator").
		AssertInertiaMatches(func(props *webtest.JSON) {
			props.Where("auth.permissions", func(perms []string) bool {
				return !slices.Contains(perms, "admin.access") && !slices.Contains(perms, "stream_lab.view")
			}).Etc()
		})

	client.ActingAs(&mod).Get("/admin").AssertForbidden()
	client.ActingAs(&mod).Get("/admin/uploads").AssertForbidden()
	client.ActingAs(&mod).Get("/admin/artwork").AssertForbidden()
	client.ActingAs(&mod).Get("/admin/roles").AssertForbidden()
	client.ActingAs(&mod).Get("/admin/users").AssertForbidden()
	client.ActingAs(&mod).Get("/admin/genres").AssertForbidden()
	client.ActingAs(&mod).Get("/admin/playlists").AssertForbidden()
	client.ActingAs(&mod).PostJSON("/admin/artwork/prewarm", nil).AssertForbidden()
	client.ActingAs(&mod).PatchJSON(fmt.Sprintf("/admin/tracks/%s", track.UUID.String()), map[string]any{"buffer_seconds": 5}).AssertForbidden()
	client.ActingAs(&mod).PostJSON("/playlists", map[string]any{"name": "Mod Mix"}).AssertOK()
	client.AssertDatabaseHas("playlists", db.Values{"name": "Mod Mix"})
	client.ActingAs(&mod).WithHeader("Range", "bytes=0-").Get(fmt.Sprintf("/stream/tracks/%s", track.UUID.String())).AssertStatus(http.StatusPartialContent)

	// Normal User can browse & stream and create playlists, but cannot edit/delete playlists, open Admin Settings, or use Stream Lab.
	client.ActingAs(&normalUser).Get("/").
		AssertOK().
		AssertProp("auth.role.slug", "user").
		AssertInertiaMatches(func(props *webtest.JSON) {
			props.Where("auth.permissions", func(perms []string) bool {
				return !slices.Contains(perms, "admin.access") && !slices.Contains(perms, "stream_lab.view")
			}).Etc()
		})

	client.ActingAs(&normalUser).Get("/admin").AssertForbidden()
	client.ActingAs(&normalUser).Get("/admin/roles").AssertForbidden()
	client.ActingAs(&normalUser).Get("/admin/users").AssertForbidden()
	client.ActingAs(&normalUser).Get("/admin/genres").AssertForbidden()
	client.ActingAs(&normalUser).Get("/admin/playlists").AssertForbidden()
	client.ActingAs(&normalUser).PostJSON("/admin/artwork/prewarm", nil).AssertForbidden()
	client.ActingAs(&normalUser).Delete(fmt.Sprintf("/playlists/%s", publicPlaylist.UUID.String())).AssertForbidden()
}

func TestAdminCanCustomizePermissionsCreateRolesAndAssignUsers(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	client.Seed("database")
	track := client.Create(factories.Track)

	admin, _ := model.Query[models.User]().WhereEq("email", "admin@pulsewave.test").First(client.Context())
	mod, _ := model.Query[models.User]().WhereEq("email", "moderator@pulsewave.test").First(client.Context())

	allPerms, err := model.Query[models.Permission]().Get(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	permIDByKey := make(map[string]int64, len(allPerms))
	for _, p := range allPerms {
		permIDByKey[p.Key] = p.ID
	}

	// Admin creates a custom "QA Tester" role with Stream Lab enabled but without Admin Settings.
	client.ActingAs(&admin).From("/admin/roles").PostJSON("/admin/roles", map[string]any{
		"name":        "QA Tester",
		"slug":        "qa-tester",
		"description": "Can run Stream Lab chunk diagnostics and prewarm artwork.",
		"permission_ids": []int64{
			permIDByKey["library.view"],
			permIDByKey["tracks.stream"],
			permIDByKey["stream_lab.view"],
		},
	}).AssertRedirect("/admin/roles")

	qaRole, err := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "qa-tester")
	if err != nil || qaRole == nil {
		t.Fatalf("expected qa-tester role to exist: %v", err)
	}

	// Assign a user to QA Tester from /admin/users and reload from DB so session reflects updated RoleID.
	qaUser := client.Create(factories.User)
	client.ActingAs(&admin).From("/admin/users").
		PatchJSON(fmt.Sprintf("/admin/users/%d/role", qaUser.ID), map[string]any{
			"role_id": qaRole.ID,
		}).
		AssertRedirect("/admin/users")

	qaUser, err = model.Find[models.User](client.Context(), qaUser.ID)
	if err != nil {
		t.Fatal(err)
	}

	client.ActingAs(&qaUser).Get("/").
		AssertOK().
		AssertProp("auth.role.slug", "qa-tester").
		AssertInertiaMatches(func(props *webtest.JSON) {
			props.Where("auth.permissions", func(perms []string) bool {
				return slices.Contains(perms, "stream_lab.view") && !slices.Contains(perms, "admin.access")
			}).Etc()
		})

	// QA Tester can prewarm via Stream Lab permission, while still blocked from Admin pages.
	client.ActingAs(&qaUser).PostJSON("/admin/artwork/prewarm", nil).AssertOK()
	client.ActingAs(&qaUser).Get("/admin").AssertForbidden()
	client.ActingAs(&qaUser).Get("/admin/uploads").AssertForbidden()

	// Customize Moderator role to revoke tracks.stream -> /stream/tracks/{id} becomes 403 immediately.
	modRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "moderator")
	client.ActingAs(&admin).From("/admin/roles").
		PatchJSON(fmt.Sprintf("/admin/roles/%d", modRole.ID), map[string]any{
			"name":        modRole.Name,
			"description": "Playlists only (streaming revoked)",
			"permission_ids": []int64{
				permIDByKey["library.view"],
				permIDByKey["playlists.view"],
			},
		}).
		AssertRedirect("/admin/roles")

	client.ActingAs(&mod).WithHeader("Range", "bytes=0-").
		Get(fmt.Sprintf("/stream/tracks/%s", track.UUID.String())).
		AssertForbidden()

	// Guardrail: Admin cannot remove roles.manage / admin.access from their own active role.
	adminRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "admin")
	client.ActingAs(&admin).From("/admin/roles").
		PatchJSON(fmt.Sprintf("/admin/roles/%d", adminRole.ID), map[string]any{
			"name":           adminRole.Name,
			"permission_ids": []int64{permIDByKey["library.view"]},
		}).
		AssertStatus(http.StatusUnprocessableEntity)

	// System roles cannot be deleted; custom roles can be deleted and users fall back to "user".
	client.ActingAs(&admin).From("/admin/roles").
		Delete(fmt.Sprintf("/admin/roles/%d", modRole.ID)).
		AssertRedirectBackWithErrors("role")

	client.ActingAs(&admin).From("/admin/roles").
		Delete(fmt.Sprintf("/admin/roles/%d", qaRole.ID)).
		AssertRedirect("/admin/roles")

	client.AssertModelMissing(qaRole)
	userRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "user")
	client.AssertDatabaseHas("users", db.Values{"id": qaUser.ID, "role_id": userRole.ID})
}
