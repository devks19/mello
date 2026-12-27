package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createTrackSimilaritiesTable(ctx context.Context) error {
	return schema.Create(ctx, "track_similarities", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("track_id").Constrained().CascadeOnDelete()
		table.ForeignID("similar_track_id").References("tracks").CascadeOnDelete()
		table.Double("genre_score").Default(0)
		table.Double("tag_score").Default(0)
		table.Double("artist_score").Default(0)
		table.Double("language_score").Default(0)
		table.Double("mood_score").Default(0)
		table.Double("bpm_score").Default(0)
		table.Double("similarity_score").Default(0)
		table.Timestamps()

		table.Unique("track_id", "similar_track_id")
		table.Index("track_id", "similarity_score", "similar_track_id")
	})
}
