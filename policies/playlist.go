package policies

import (
	"context"
	"slices"

	"go.laravel.com/auth"

	"app/entity"
	"app/models"
	"app/services"
)

func ViewPlaylist(playlist *models.Playlist) auth.GuestAbility[models.User] {
	return func(ctx context.Context, user *models.User) error {
		if user == nil {
			return auth.Allow(playlist.IsPublic && slices.Contains(entity.GuestPermissions, "playlists.view"))
		}

		canView, err := services.From(ctx).RBAC.UserHasPermission(ctx, user, "playlists.view")
		if err != nil {
			return err
		}
		if !canView {
			return auth.Allow(false)
		}

		if playlist.IsPublic {
			return nil
		}
		if playlist.UserID == nil || *playlist.UserID != user.ID {
			return auth.DenyAsNotFound()
		}
		return nil
	}
}

func UpdatePlaylist(playlist *models.Playlist) auth.Ability[models.User] {
	return func(ctx context.Context, user *models.User) error {
		if playlist.IsPublic {
			canManagePublic, err := services.From(ctx).RBAC.UserHasPermission(ctx, user, "public_playlists.manage")
			if err != nil {
				return err
			}
			return auth.Allow(canManagePublic)
		}

		if playlist.UserID == nil || *playlist.UserID != user.ID {
			return auth.DenyAsNotFound()
		}

		canUpdate, err := services.From(ctx).RBAC.UserHasPermission(ctx, user, "playlists.update")
		if err != nil {
			return err
		}
		return auth.Allow(canUpdate)
	}
}

func DeletePlaylist(playlist *models.Playlist) auth.Ability[models.User] {
	return func(ctx context.Context, user *models.User) error {
		if playlist.IsPublic {
			canManagePublic, err := services.From(ctx).RBAC.UserHasPermission(ctx, user, "public_playlists.manage")
			if err != nil {
				return err
			}
			return auth.Allow(canManagePublic)
		}

		if playlist.UserID == nil || *playlist.UserID != user.ID {
			return auth.DenyAsNotFound()
		}

		canDelete, err := services.From(ctx).RBAC.UserHasPermission(ctx, user, "playlists.delete")
		if err != nil {
			return err
		}
		return auth.Allow(canDelete)
	}
}
