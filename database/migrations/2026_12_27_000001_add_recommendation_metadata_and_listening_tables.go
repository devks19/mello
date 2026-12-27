package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addRecommendationMetadataAndListeningTables(ctx context.Context) error {
	if err := schema.Alter(ctx, "tracks", func(table *schema.Blueprint) {
		table.JSONB("tags").Default("[]")
		table.String("language").Default("")
		table.String("mood").Default("")
		table.Boolean("is_published").Default(true)
		table.Timestamp("released_at").Nullable()

		table.Index("is_published", "genre")
		table.Index("artist")
		table.Index("released_at")
	}); err != nil {
		return err
	}

	if err := schema.Alter(ctx, "users", func(table *schema.Blueprint) {
		table.JSONB("onboarding_genres").Default("[]")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "listening_histories", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.ForeignID("track_id").Constrained().CascadeOnDelete()
		table.String("playback_session_id").Length(128)
		table.Timestamp("started_at")
		table.Double("listening_duration_seconds").Default(0)
		table.Double("track_duration_seconds").Default(0)
		table.Double("completion_percentage").Default(0)
		table.Boolean("is_skipped").Default(false)
		table.String("event_type").Length(32)
		table.Double("interaction_score").Default(0)
		table.Timestamp("event_at")
		table.Timestamp("created_at").Nullable()

		table.Index("user_id", "event_at")
		table.Index("track_id", "event_at")
		table.Index("user_id", "playback_session_id", "track_id")
		table.Index("user_id", "is_skipped", "event_at")
	}); err != nil {
		return err
	}

	return schema.Create(ctx, "user_track_interactions", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").Constrained().CascadeOnDelete()
		table.ForeignID("track_id").Constrained().CascadeOnDelete()
		table.Boolean("is_liked").Default(false)
		table.Timestamp("liked_at").Nullable()
		table.Boolean("is_saved").Default(false)
		table.Timestamp("saved_at").Nullable()
		table.Integer("playlist_add_count").Default(0)
		table.Integer("play_count").Default(0)
		table.Integer("skip_count").Default(0)
		table.Timestamp("last_played_at").Nullable()
		table.Timestamps()

		table.Unique("user_id", "track_id")
		table.Index("user_id", "is_liked")
		table.Index("user_id", "is_saved")
		table.Index("user_id", "last_played_at")
	})
}
