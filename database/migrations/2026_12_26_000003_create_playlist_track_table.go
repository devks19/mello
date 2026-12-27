package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createPlaylistTrackTable(ctx context.Context) error {
	return schema.Create(ctx, "playlist_track", func(table *schema.Blueprint) {
		table.ForeignID("playlist_id").Constrained().CascadeOnDelete()
		table.ForeignID("track_id").Constrained().CascadeOnDelete()
		table.Integer("position").Default(0)
		table.Timestamp("created_at").Nullable()

		table.Unique("playlist_id", "track_id")
		table.Index("playlist_id", "position")
	})
}
