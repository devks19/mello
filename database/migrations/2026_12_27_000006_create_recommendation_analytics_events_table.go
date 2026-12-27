package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createRecommendationAnalyticsEventsTable(ctx context.Context) error {
	return schema.Create(ctx, "recommendation_analytics_events", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Nullable().Constrained().NullOnDelete()
		table.ForeignID("track_id").Constrained().CascadeOnDelete()
		table.BigInteger("batch_item_id").Nullable()
		table.String("event_type").Length(32)
		table.Double("completion_percentage").Default(0)
		table.Double("listening_duration_seconds").Default(0)
		table.String("source").Length(32).Default("home_feed")
		table.Timestamp("created_at").Nullable()

		table.Index("event_type", "created_at")
		table.Index("track_id", "event_type")
		table.Index("user_id", "created_at")
	})
}
