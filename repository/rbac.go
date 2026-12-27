package repository

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type RBACRepository struct{}

func NewRBACRepository() *RBACRepository {
	return &RBACRepository{}
}

func (r *RBACRepository) ListPermissions(ctx context.Context) ([]models.Permission, error) {
	return model.Query[models.Permission]().OrderBy("id").Get(ctx)
}

func (r *RBACRepository) FindPermissionsByIDs(ctx context.Context, ids []int64) ([]models.Permission, error) {
	return model.Query[models.Permission]().FindMany(ctx, ids)
}

func (r *RBACRepository) CreatePermission(ctx context.Context, perm *models.Permission) error {
	return model.Create(ctx, perm)
}

func (r *RBACRepository) ListRolesWithPermissionsAndCounts(ctx context.Context) ([]models.Role, error) {
	return model.Query[models.Role]().With("permissions").WithCount("users").OrderBy("id").Get(ctx)
}

func (r *RBACRepository) ListRolesWithUserCounts(ctx context.Context) ([]models.Role, error) {
	return model.Query[models.Role]().WithCount("users").OrderBy("id").Get(ctx)
}

func (r *RBACRepository) CountRoles(ctx context.Context) (int, error) {
	return model.Query[models.Role]().Count(ctx)
}

func (r *RBACRepository) FindRoleBySlug(ctx context.Context, slug string) (*models.Role, error) {
	role, err := model.Query[models.Role]().WhereEq("slug", slug).First(ctx)
	if err != nil {
		if db.IsNotFound(err) {
			return nil, nil
		}
		return nil, err
	}
	return &role, nil
}

func (r *RBACRepository) FindRoleWithPermissions(ctx context.Context, roleID int64) (*models.Role, error) {
	role, err := model.Query[models.Role]().With("permissions").Find(ctx, roleID)
	if err != nil {
		if db.IsNotFound(err) {
			return nil, nil
		}
		return nil, err
	}
	return &role, nil
}

func (r *RBACRepository) ExistsRoleByNameExcludingID(ctx context.Context, name string, id int64) (bool, error) {
	return model.Query[models.Role]().WhereEq("name", name).Where("id", "!=", id).Exists(ctx)
}

func (r *RBACRepository) CreateRoleWithPermissions(ctx context.Context, role *models.Role, permIDs []int64) error {
	return db.Transaction(ctx, func(tx context.Context) error {
		if err := model.Create(tx, role); err != nil {
			return err
		}
		if len(permIDs) == 0 {
			return nil
		}
		_, err := model.Sync(tx, role, "permissions", permIDs)
		return err
	})
}

func (r *RBACRepository) UpdateRoleWithPermissions(ctx context.Context, role *models.Role, name, description string, permIDs []int64) error {
	return db.Transaction(ctx, func(tx context.Context) error {
		if err := model.Update(tx, role, db.Values{
			"name":        name,
			"description": description,
		}); err != nil {
			return err
		}
		_, err := model.Sync(tx, role, "permissions", permIDs)
		return err
	})
}

func (r *RBACRepository) AttachMissingPermissions(ctx context.Context, role *models.Role, permIDs []int64) error {
	_, err := model.AttachMissingTo(ctx, role, "permissions", permIDs...)
	return err
}

func (r *RBACRepository) DeleteRoleAndReassignUsers(ctx context.Context, role *models.Role, fallbackRoleID *int64) error {
	return db.Transaction(ctx, func(tx context.Context) error {
		var fallback any
		if fallbackRoleID != nil && *fallbackRoleID != role.ID {
			fallback = *fallbackRoleID
		}
		if _, err := model.Query[models.User]().
			WhereEq("role_id", role.ID).
			Update(tx, db.Values{"role_id": fallback}); err != nil {
			return err
		}
		return model.Delete(tx, role)
	})
}

func (r *RBACRepository) ListUsersWithRole(ctx context.Context) ([]models.User, error) {
	return model.Query[models.User]().With("role").OrderBy("id").Get(ctx)
}

func (r *RBACRepository) CountUsers(ctx context.Context) (int, error) {
	return model.Query[models.User]().Count(ctx)
}

func (r *RBACRepository) UpdateUserRole(ctx context.Context, user *models.User, roleID int64) error {
	return model.Update(ctx, user, db.Values{"role_id": roleID})
}
