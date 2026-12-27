package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createTracksTable(ctx context.Context) error {
	return schema.Create(ctx, "tracks", func(table *schema.Blueprint) {
		table.ID()
		table.String("title")
		table.String("artist")
		table.String("album")
		table.String("genre")
		table.Integer("duration_seconds")
		table.Integer("bpm")
		table.String("accent_color").Length(16)
		table.String("art_hash").Length(32)
		table.String("audio_path")
		table.BigInteger("file_size")
		table.Integer("chunk_size")
		table.BigInteger("play_count").Default(0)
		table.JSONB("waveform").Default("[]")
		table.Timestamps()

		table.Index("genre")
	})
}
