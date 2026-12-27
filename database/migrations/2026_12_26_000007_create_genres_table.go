package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createGenresTable(ctx context.Context) error {
	return schema.Create(ctx, "genres", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Length(60).Unique()
		table.String("slug").Length(80).Unique()
		table.String("description").Default("")
		table.Timestamps()
	})
}
