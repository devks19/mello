package migrations

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/schema"
)

func addUUIDAndArtworkToTracksAndPlaylists(ctx context.Context) error {
	if err := schema.Alter(ctx, "tracks", func(table *schema.Blueprint) {
		table.UUID("uuid").Nullable()
	}); err != nil {
		return err
	}

	if _, err := db.Table("tracks").
		WhereNull("uuid").
		Update(ctx, db.Values{"uuid": db.Raw("gen_random_uuid()")}); err != nil {
		return err
	}

	if err := schema.Alter(ctx, "tracks", func(table *schema.Blueprint) {
		table.UUID("uuid").Change()
		table.Unique("uuid")
	}); err != nil {
		return err
	}

	if err := schema.Alter(ctx, "playlists", func(table *schema.Blueprint) {
		table.UUID("uuid").Nullable()
		table.String("art_path").Nullable()
		table.String("art_hash").Default("")
	}); err != nil {
		return err
	}

	if _, err := db.Table("playlists").
		WhereNull("uuid").
		Update(ctx, db.Values{"uuid": db.Raw("gen_random_uuid()")}); err != nil {
		return err
	}

	if err := schema.Alter(ctx, "playlists", func(table *schema.Blueprint) {
		table.UUID("uuid").Change()
		table.Unique("uuid")
	}); err != nil {
		return err
	}

	return schema.Alter(ctx, "track_user_plays", func(table *schema.Blueprint) {
		table.Double("position_seconds").Default(0)
		table.Timestamp("updated_at").Nullable()
		table.Index("user_id", "updated_at")
	})
}
