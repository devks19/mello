package feature_test

import (
	"bytes"
	"fmt"
	"image/png"
	"net/http"
	"testing"

	"go.laravel.com/laraveltest"

	"app/database/factories"
	"app/models"
	"app/services"
	"app/tests"
)

func TestAlbumArtVariantsCacheAndRevalidate(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	track := client.Create(factories.Track)

	missRes := client.Get(fmt.Sprintf("/api/tracks/%s/artwork?size=thumb", track.UUID.String())).
		AssertOK().
		AssertHeader("Content-Type", "image/png").
		AssertHeader("X-Artwork-Cache", "MISS").
		AssertHeader("X-Artwork-Variant", "thumb").
		AssertHeader("X-Artwork-Dimensions", "96x96").
		AssertHeaderContains("Cache-Control", "public")

	img, err := png.Decode(bytes.NewBufferString(missRes.Body))
	if err != nil {
		t.Fatalf("expected valid PNG body: %v", err)
	}
	if img.Bounds().Dx() != 96 || img.Bounds().Dy() != 96 {
		t.Fatalf("got %dx%d, want 96x96", img.Bounds().Dx(), img.Bounds().Dy())
	}

	etag := missRes.Header.Get("ETag")
	if etag == "" {
		t.Fatal("expected ETag header on artwork response")
	}

	hitRes := client.Get(fmt.Sprintf("/api/tracks/%s/artwork?size=thumb", track.UUID.String())).
		AssertOK().
		AssertHeader("X-Artwork-Cache", "HIT").
		AssertHeader("ETag", etag)

	if hitRes.Body != missRes.Body {
		t.Fatal("expected cached artwork bytes to match initial render")
	}

	client.WithHeader("If-None-Match", etag).
		Get(fmt.Sprintf("/api/tracks/%s/artwork?size=thumb", track.UUID.String())).
		AssertStatus(http.StatusNotModified).
		AssertHeader("X-Artwork-Cache", "HIT")

	coverRes := client.Get(fmt.Sprintf("/api/tracks/%s/artwork?size=cover", track.UUID.String())).
		AssertOK().
		AssertHeader("X-Artwork-Variant", "cover").
		AssertHeader("X-Artwork-Dimensions", "400x400")

	if len(coverRes.Body) <= len(missRes.Body) {
		t.Fatalf("expected cover artwork (%d bytes) to be larger than thumb (%d bytes)", len(coverRes.Body), len(missRes.Body))
	}
}

func TestConcurrentArtworkPrewarm(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	if err := services.From(client.Context()).RBAC.EnsureSeeded(client.Context()); err != nil {
		t.Fatal(err)
	}
	adminRole, _ := services.From(client.Context()).RBAC.FindRoleBySlug(client.Context(), "admin")
	admin := client.Create(factories.User, func(u *models.User) {
		u.RoleID = &adminRole.ID
	})
	client.CreateMany(3, factories.Track)

	client.ActingAs(&admin).PostJSON("/admin/artwork/prewarm", nil).
		AssertOK().
		AssertJSON(map[string]any{
			"hits":           0,
			"generated":      6,
			"total_variants": 6,
		})

	client.ActingAs(&admin).PostJSON("/admin/artwork/prewarm", nil).
		AssertOK().
		AssertJSON(map[string]any{
			"hits":           6,
			"generated":      0,
			"total_variants": 6,
		})
}
