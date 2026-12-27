package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createRolesAndPermissionsTables(ctx context.Context) error {
	if err := schema.Create(ctx, "roles", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Length(80).Unique()
		table.String("slug").Length(80).Unique()
		table.String("description").Default("")
		table.Boolean("is_system").Default(false)
		table.Timestamps()
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "permissions", func(table *schema.Blueprint) {
		table.ID()
		table.String("key").Length(100).Unique()
		table.String("name").Length(120)
		table.String("module").Length(80)
		table.String("description").Default("")
		table.Timestamps()

		table.Index("module")
	}); err != nil {
		return err
	}

	return schema.Create(ctx, "role_permission", func(table *schema.Blueprint) {
		table.ForeignID("role_id").Constrained().CascadeOnDelete()
		table.ForeignID("permission_id").Constrained().CascadeOnDelete()
		table.Timestamp("created_at").Nullable()

		table.Unique("role_id", "permission_id")
	})
}
