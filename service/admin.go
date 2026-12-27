package service

import (
	"context"

	"app/entity"
	"app/models"
	"app/repository"
)

type AdminService struct {
	tracks    *repository.TrackRepository
	playlists *repository.PlaylistRepository
	genres    *repository.GenreRepository
	rbacRepo  *repository.RBACRepository
	rbac      *RBACService
	catalog   *CatalogService
}

func NewAdminService(
	tracks *repository.TrackRepository,
	playlists *repository.PlaylistRepository,
	genres *repository.GenreRepository,
	rbacRepo *repository.RBACRepository,
	rbac *RBACService,
	catalog *CatalogService,
) *AdminService {
	return &AdminService{
		tracks:    tracks,
		playlists: playlists,
		genres:    genres,
		rbacRepo:  rbacRepo,
		rbac:      rbac,
		catalog:   catalog,
	}
}

func (s *AdminService) DashboardData(ctx context.Context, user *models.User) ([]models.Track, []models.Playlist, entity.AdminStats, error) {
	tracks, err := s.tracks.ListAllOrdered(ctx)
	if err != nil {
		return nil, nil, entity.AdminStats{}, err
	}

	playlists, err := s.catalog.PersonalPlaylistsForUser(ctx, user)
	if err != nil {
		return nil, nil, entity.AdminStats{}, err
	}

	publicCount, err := s.playlists.CountPublic(ctx)
	if err != nil {
		return nil, nil, entity.AdminStats{}, err
	}

	genresCount, err := s.genres.Count(ctx)
	if err != nil {
		return nil, nil, entity.AdminStats{}, err
	}

	rolesCount, err := s.rbacRepo.CountRoles(ctx)
	if err != nil {
		return nil, nil, entity.AdminStats{}, err
	}

	usersCount, err := s.rbacRepo.CountUsers(ctx)
	if err != nil {
		return nil, nil, entity.AdminStats{}, err
	}

	var totalBytes int64
	var totalBuffer int
	var customArtwork int
	for _, t := range tracks {
		totalBytes += t.FileSize
		totalBuffer += max(1, t.BufferSeconds)
		if t.ArtPath != nil && *t.ArtPath != "" {
			customArtwork++
		}
	}

	avgBuffer := 2
	if len(tracks) > 0 {
		avgBuffer = max(1, totalBuffer/len(tracks))
	}

	return tracks, playlists, entity.AdminStats{
		TracksCount:          len(tracks),
		PlaylistsCount:       len(playlists),
		PublicPlaylistsCount: publicCount,
		GenresCount:          genresCount,
		TotalAudioBytes:      totalBytes,
		AvgBufferSeconds:     avgBuffer,
		CustomArtworkCount:   customArtwork,
		RolesCount:           rolesCount,
		UsersCount:           usersCount,
	}, nil
}

func (s *AdminService) UploadsData(ctx context.Context, user *models.User) ([]models.Track, []models.Genre, []models.Playlist, error) {
	if err := s.catalog.EnsureGenresSeeded(ctx); err != nil {
		return nil, nil, nil, err
	}

	tracks, err := s.tracks.ListAllLatest(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	genres, err := s.genres.ListOrdered(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	playlists, err := s.catalog.PersonalPlaylistsForUser(ctx, user)
	if err != nil {
		return nil, nil, nil, err
	}

	return tracks, genres, playlists, nil
}

func (s *AdminService) GenresData(ctx context.Context, user *models.User) ([]models.Genre, map[string]int, []models.Playlist, error) {
	if err := s.catalog.EnsureGenresSeeded(ctx); err != nil {
		return nil, nil, nil, err
	}

	genres, err := s.genres.ListOrdered(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	tracks, err := s.tracks.ListAllOrdered(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	playlists, err := s.catalog.PersonalPlaylistsForUser(ctx, user)
	if err != nil {
		return nil, nil, nil, err
	}

	counts := make(map[string]int)
	for _, t := range tracks {
		counts[t.Genre]++
	}

	return genres, counts, playlists, nil
}

func (s *AdminService) PublicPlaylistsData(ctx context.Context, user *models.User) ([]models.Playlist, []models.Track, []models.Playlist, error) {
	publicPlaylists, err := s.playlists.PublicCatalog(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	tracks, err := s.tracks.ListAllOrdered(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	personalPlaylists, err := s.catalog.PersonalPlaylistsForUser(ctx, user)
	if err != nil {
		return nil, nil, nil, err
	}

	return publicPlaylists, tracks, personalPlaylists, nil
}

func (s *AdminService) ArtworkData(ctx context.Context, user *models.User) ([]models.Track, []models.Playlist, error) {
	tracks, err := s.tracks.ListAllLatest(ctx)
	if err != nil {
		return nil, nil, err
	}

	playlists, err := s.catalog.PersonalPlaylistsForUser(ctx, user)
	if err != nil {
		return nil, nil, err
	}

	return tracks, playlists, nil
}

func (s *AdminService) RolesData(ctx context.Context, user *models.User) ([]models.Role, []models.Permission, []models.Playlist, error) {
	if err := s.rbac.EnsureSeeded(ctx); err != nil {
		return nil, nil, nil, err
	}

	roles, err := s.rbacRepo.ListRolesWithPermissionsAndCounts(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	perms, err := s.rbacRepo.ListPermissions(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	playlists, err := s.catalog.PersonalPlaylistsForUser(ctx, user)
	if err != nil {
		return nil, nil, nil, err
	}

	return roles, perms, playlists, nil
}

func (s *AdminService) UsersData(ctx context.Context, user *models.User) ([]models.User, []models.Role, []models.Playlist, error) {
	if err := s.rbac.EnsureSeeded(ctx); err != nil {
		return nil, nil, nil, err
	}

	users, err := s.rbacRepo.ListUsersWithRole(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	roles, err := s.rbacRepo.ListRolesWithUserCounts(ctx)
	if err != nil {
		return nil, nil, nil, err
	}

	playlists, err := s.catalog.PersonalPlaylistsForUser(ctx, user)
	if err != nil {
		return nil, nil, nil, err
	}

	return users, roles, playlists, nil
}
