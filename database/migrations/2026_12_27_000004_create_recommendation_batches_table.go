package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createRecommendationBatchesTables(ctx context.Context) error {
	if err := schema.Create(ctx, "recommendation_batches", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.String("status").Length(32).Default("active")
		table.Timestamp("generated_at")
		table.Timestamp("expires_at")
		table.Timestamps()

		table.Index("user_id", "status", "expires_at")
	}); err != nil {
		return err
	}

	return schema.Create(ctx, "recommendation_batch_items", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("batch_id").References("recommendation_batches").CascadeOnDelete()
		table.ForeignID("track_id").Constrained().CascadeOnDelete()
		table.Integer("position")
		table.Double("recommendation_score").Default(0)
		table.String("source").Length(32).Default("personalized")
		table.Timestamp("served_at").Nullable()
		table.Timestamp("created_at").Nullable()

		table.Unique("batch_id", "track_id")
		table.Unique("batch_id", "position")
		table.Index("batch_id", "served_at", "position")
	})
}
