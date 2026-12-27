package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addMediaMetadataToTracksTable(ctx context.Context) error {
	return schema.Alter(ctx, "tracks", func(table *schema.Blueprint) {
		table.Integer("buffer_seconds").Default(2)
		table.String("audio_mime").Default("audio/wav")
		table.String("art_path").Nullable()
	})
}
