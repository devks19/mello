package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createUserPreferenceProfileTables(ctx context.Context) error {
	if err := schema.Create(ctx, "user_genre_preferences", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.String("genre").Length(120)
		table.Double("raw_score").Default(0)
		table.Double("decayed_score").Default(0)
		table.Double("normalized_score").Default(0)
		table.Integer("interaction_count").Default(0)
		table.Timestamp("last_interacted_at").Nullable()
		table.Timestamps()

		table.Unique("user_id", "genre")
		table.Index("user_id", "normalized_score")
	}); err != nil {
		return err
	}

	return schema.Create(ctx, "user_artist_preferences", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.String("artist").Length(180)
		table.Double("raw_score").Default(0)
		table.Double("decayed_score").Default(0)
		table.Double("normalized_score").Default(0)
		table.Integer("interaction_count").Default(0)
		table.Timestamp("last_interacted_at").Nullable()
		table.Timestamps()

		table.Unique("user_id", "artist")
		table.Index("user_id", "normalized_score")
	})
}
