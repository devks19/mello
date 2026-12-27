package service

import (
	"context"
	"fmt"
	"regexp"
	"slices"
	"strings"

	"app/entity"
	"app/models"
	"app/repository"
)

var nonSlugChars = regexp.MustCompile(`[^a-z0-9_-]+`)

type RBACService struct {
	repo *repository.RBACRepository
}

func NewRBACService(repo *repository.RBACRepository) *RBACService {
	return &RBACService{repo: repo}
}

func (s *RBACService) Slugify(input string) string {
	cleaned := strings.ToLower(strings.TrimSpace(input))
	cleaned = nonSlugChars.ReplaceAllString(cleaned, "-")
	return strings.Trim(cleaned, "-_")
}

func (s *RBACService) EnsureSeeded(ctx context.Context) error {
	existingPerms, err := s.repo.ListPermissions(ctx)
	if err != nil {
		return err
	}

	permByKey := make(map[string]models.Permission, len(existingPerms))
	for _, p := range existingPerms {
		permByKey[p.Key] = p
	}

	for _, def := range entity.PermissionCatalog {
		if existing, ok := permByKey[def.Key]; ok {
			permByKey[def.Key] = existing
			continue
		}
		p := models.Permission{
			Key:         def.Key,
			Name:        def.Name,
			Module:      def.Module,
			Description: def.Description,
		}
		if err := s.repo.CreatePermission(ctx, &p); err != nil {
			return err
		}
		permByKey[def.Key] = p
	}

	allIDs := make([]int64, 0, len(entity.PermissionCatalog))
	for _, p := range permByKey {
		allIDs = append(allIDs, p.ID)
	}

	for _, tpl := range entity.DefaultRoles {
		existingRole, err := s.repo.FindRoleBySlug(ctx, tpl.Slug)
		if err != nil {
			return err
		}
		if existingRole != nil {
			if tpl.Slug == "admin" && len(allIDs) > 0 {
				if err := s.repo.AttachMissingPermissions(ctx, existingRole, allIDs); err != nil {
					return err
				}
			}
			continue
		}

		role := models.Role{
			Name:        tpl.Name,
			Slug:        tpl.Slug,
			Description: tpl.Description,
			IsSystem:    tpl.IsSystem,
		}
		permIDs := make([]int64, 0, len(tpl.Permissions))
		for _, key := range tpl.Permissions {
			if p, ok := permByKey[key]; ok {
				permIDs = append(permIDs, p.ID)
			}
		}
		if err := s.repo.CreateRoleWithPermissions(ctx, &role, permIDs); err != nil {
			return err
		}
	}

	return nil
}

func (s *RBACService) FindRoleBySlug(ctx context.Context, slug string) (*models.Role, error) {
	return s.repo.FindRoleBySlug(ctx, slug)
}

func (s *RBACService) ResolveUserAuthContext(ctx context.Context, user *models.User) (*models.Role, []string, error) {
	if user == nil || user.RoleID == nil {
		return nil, slices.Clone(entity.GuestPermissions), nil
	}

	role, err := s.repo.FindRoleWithPermissions(ctx, *user.RoleID)
	if err != nil {
		return nil, nil, err
	}
	if role == nil {
		return nil, slices.Clone(entity.GuestPermissions), nil
	}

	keys := make([]string, 0, len(role.Permissions))
	for _, p := range role.Permissions {
		keys = append(keys, p.Key)
	}
	return role, keys, nil
}

func (s *RBACService) UserHasPermission(ctx context.Context, user *models.User, perm string) (bool, error) {
	if user == nil {
		return false, nil
	}
	_, keys, err := s.ResolveUserAuthContext(ctx, user)
	if err != nil {
		return false, err
	}
	return slices.Contains(keys, perm), nil
}

func (s *RBACService) UserHasAnyPermission(ctx context.Context, user *models.User, perms ...string) (bool, error) {
	if user == nil {
		return false, nil
	}
	_, keys, err := s.ResolveUserAuthContext(ctx, user)
	if err != nil {
		return false, err
	}
	for _, perm := range perms {
		if slices.Contains(keys, perm) {
			return true, nil
		}
	}
	return false, nil
}

func (s *RBACService) CreateRole(ctx context.Context, name, rawSlug, description string, permIDs []int64) (models.Role, error) {
	slug := strings.TrimSpace(strings.ToLower(rawSlug))
	if slug == "" {
		slug = s.Slugify(name)
	}
	if slug == "" {
		return models.Role{}, entity.NewValidationError("slug", "Enter a valid role slug.")
	}

	existing, err := s.repo.FindRoleBySlug(ctx, slug)
	if err != nil {
		return models.Role{}, err
	}
	if existing != nil {
		return models.Role{}, entity.NewValidationError("slug", fmt.Sprintf("Role slug %q is already in use.", slug))
	}

	role := models.Role{
		Name:        strings.TrimSpace(name),
		Slug:        slug,
		Description: strings.TrimSpace(description),
		IsSystem:    false,
	}
	if err := s.repo.CreateRoleWithPermissions(ctx, &role, permIDs); err != nil {
		return models.Role{}, err
	}
	return role, nil
}

func (s *RBACService) UpdateRole(ctx context.Context, role *models.Role, currentUser *models.User, name, description string, permIDs []int64) error {
	trimmedName := strings.TrimSpace(name)
	if !strings.EqualFold(trimmedName, role.Name) {
		dup, err := s.repo.ExistsRoleByNameExcludingID(ctx, trimmedName, role.ID)
		if err != nil {
			return err
		}
		if dup {
			return entity.NewValidationError("name", "Another role already uses this name.")
		}
	}

	if currentUser != nil && currentUser.RoleID != nil && *currentUser.RoleID == role.ID {
		selectedPerms, err := s.repo.FindPermissionsByIDs(ctx, permIDs)
		if err != nil {
			return err
		}
		hasAdminAccess := false
		hasRolesManage := false
		for _, p := range selectedPerms {
			if p.Key == "admin.access" {
				hasAdminAccess = true
			}
			if p.Key == "roles.manage" {
				hasRolesManage = true
			}
		}
		if !hasAdminAccess || !hasRolesManage {
			return entity.NewValidationError("permission_ids", "You cannot remove Admin Access or Roles Management from your own active role.")
		}
	}

	return s.repo.UpdateRoleWithPermissions(ctx, role, trimmedName, strings.TrimSpace(description), permIDs)
}

func (s *RBACService) DeleteRole(ctx context.Context, role *models.Role) error {
	if role.IsSystem {
		return entity.NewValidationError("role", "System roles cannot be deleted, though their permissions can be customized.")
	}

	fallbackRole, err := s.repo.FindRoleBySlug(ctx, "user")
	if err != nil {
		return err
	}
	var fallbackID *int64
	if fallbackRole != nil {
		fallbackID = &fallbackRole.ID
	}

	return s.repo.DeleteRoleAndReassignUsers(ctx, role, fallbackID)
}

func (s *RBACService) AssignUserRole(ctx context.Context, targetUser, currentUser *models.User, roleID int64) (*models.Role, error) {
	role, err := s.repo.FindRoleWithPermissions(ctx, roleID)
	if err != nil {
		return nil, err
	}
	if role == nil {
		return nil, entity.NewValidationError("role_id", "Selected role does not exist.")
	}

	if currentUser != nil && currentUser.ID == targetUser.ID {
		canManage := false
		for _, p := range role.Permissions {
			if p.Key == "roles.manage" {
				canManage = true
				break
			}
		}
		if !canManage {
			return nil, entity.NewValidationError("role_id", "You cannot switch your own account to a role without roles.manage.")
		}
	}

	if err := s.repo.UpdateUserRole(ctx, targetUser, role.ID); err != nil {
		return nil, err
	}
	return role, nil
}
