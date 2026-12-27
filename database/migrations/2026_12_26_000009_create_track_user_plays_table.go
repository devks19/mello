package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createTrackUserPlaysTable(ctx context.Context) error {
	return schema.Create(ctx, "track_user_plays", func(table *schema.Blueprint) {
		table.ForeignID("track_id").Constrained().CascadeOnDelete()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.Timestamp("created_at").Nullable()

		table.Unique("track_id", "user_id")
		table.Index("track_id")
		table.Index("user_id")
	})
}
