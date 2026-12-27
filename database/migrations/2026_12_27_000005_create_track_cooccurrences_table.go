package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createTrackCooccurrencesTable(ctx context.Context) error {
	return schema.Create(ctx, "track_cooccurrences", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("track_id").Constrained().CascadeOnDelete()
		table.ForeignID("related_track_id").References("tracks").CascadeOnDelete()
		table.Integer("shared_users_count").Default(0)
		table.Integer("track_users_count").Default(0)
		table.Integer("related_users_count").Default(0)
		table.Double("cosine_score").Default(0)
		table.Timestamps()

		table.Unique("track_id", "related_track_id")
		table.Index("track_id", "cosine_score", "related_track_id")
	})
}
