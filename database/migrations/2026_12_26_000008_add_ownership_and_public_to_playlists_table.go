package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func addOwnershipAndPublicToPlaylistsTable(ctx context.Context) error {
	if err := schema.Alter(ctx, "playlists", func(table *schema.Blueprint) {
		table.ForeignID("user_id").Nullable().Constrained().NullOnDelete()
		table.Boolean("is_public").Default(false)
		table.Index("is_public", "user_id")
	}); err != nil {
		return err
	}

	// Existing curated catalog playlists (with no user_id) become public playlists.
	_, err := db.Table("playlists").
		WhereNull("user_id").
		Update(ctx, db.Values{"is_public": true})
	return err
}
