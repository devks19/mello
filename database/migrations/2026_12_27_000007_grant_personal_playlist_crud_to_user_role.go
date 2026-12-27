package migrations

import (
	"context"

	"go.laravel.com/db"
)

func grantPersonalPlaylistCRUDToUserRole(ctx context.Context) error {
	_, err := db.Exec(ctx, `
		INSERT INTO role_permission (role_id, permission_id)
		SELECT r.id, p.id
		FROM roles r
		CROSS JOIN permissions p
		WHERE r.slug = 'user'
		  AND p.key IN ('playlists.update', 'playlists.delete')
		ON CONFLICT DO NOTHING
	`)
	return err
}
