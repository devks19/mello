package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createPlaylistsTable(ctx context.Context) error {
	return schema.Create(ctx, "playlists", func(table *schema.Blueprint) {
		table.ID()
		table.String("name")
		table.Text("description").Nullable()
		table.Timestamps()
	})
}
