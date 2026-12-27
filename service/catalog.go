package service

import (
	"cmp"
	"context"
	"fmt"
	"slices"
	"strings"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/storage"
	"go.laravel.com/validation"
	"go.laravel.com/web"

	"app/entity"
	"app/models"
	"app/repository"
	"app/support/media"
)

type UploadTrackInput struct {
	Title           string
	Artist          string
	Album           string
	Genre           string
	Tags            string
	BPM             *int
	AccentColor     *string
	BufferSeconds   int
	DurationSeconds *int
	Audio           *web.Upload
	CoverArt        *web.Upload
}

type UpdateTrackInput struct {
	Title         validation.Sometimes[string]
	Artist        validation.Sometimes[string]
	Album         validation.Sometimes[string]
	Genre         validation.Sometimes[string]
	Tags          validation.Sometimes[string]
	BPM           validation.Sometimes[int]
	AccentColor   validation.Sometimes[string]
	BufferSeconds validation.Sometimes[int]
}

type CatalogService struct {
	tracks    *repository.TrackRepository
	playlists *repository.PlaylistRepository
	genres    *repository.GenreRepository
	rbac      *RBACService
	media     *MediaService
	listening *ListeningService
}

func NewCatalogService(
	tracks *repository.TrackRepository,
	playlists *repository.PlaylistRepository,
	genres *repository.GenreRepository,
	rbac *RBACService,
	media *MediaService,
	listening *ListeningService,
) *CatalogService {
	return &CatalogService{
		tracks:    tracks,
		playlists: playlists,
		genres:    genres,
		rbac:      rbac,
		media:     media,
		listening: listening,
	}
}

func (s *CatalogService) EnsureGenresSeeded(ctx context.Context) error {
	count, err := s.genres.Count(ctx)
	if err != nil {
		return err
	}
	if count > 0 {
		return nil
	}

	for _, g := range entity.DefaultGenres {
		genre := models.Genre{
			Name:        g.Name,
			Slug:        s.rbac.Slugify(g.Name),
			Description: g.Description,
		}
		if err := s.genres.Create(ctx, &genre); err != nil {
			return err
		}
	}
	return nil
}

func (s *CatalogService) PersonalPlaylistsForUser(ctx context.Context, user *models.User) ([]models.Playlist, error) {
	if user == nil {
		return []models.Playlist{}, nil
	}
	return s.playlists.PersonalForUser(ctx, user.ID)
}

func (s *CatalogService) LikedTracksForUser(ctx context.Context, user *models.User) ([]models.Track, error) {
	if user == nil || s.listening == nil {
		return []models.Track{}, nil
	}
	return s.listening.ListLikedTracksForUser(ctx, user.ID)
}

func (s *CatalogService) PublicPlaylists(ctx context.Context) ([]models.Playlist, error) {
	return s.playlists.PublicCatalog(ctx)
}

func (s *CatalogService) ListAllTracksOrdered(ctx context.Context) ([]models.Track, error) {
	return s.tracks.ListAllOrdered(ctx)
}

func (s *CatalogService) ListGenreNames(ctx context.Context) ([]string, error) {
	genreRows, err := s.genres.ListOrdered(ctx)
	if err != nil {
		return nil, err
	}
	names := make([]string, 0, len(genreRows))
	for _, g := range genreRows {
		if !slices.Contains(names, g.Name) {
			names = append(names, g.Name)
		}
	}
	return names, nil
}

func (s *CatalogService) LibraryData(ctx context.Context, user *models.User) (
	tracks []models.Track,
	playlists []models.Playlist,
	publicPlaylists []models.Playlist,
	genres []string,
	lastPlayed *entity.LastPlayedState,
	err error,
) {
	tracks, err = s.tracks.ListAllOrdered(ctx)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}

	playlists, err = s.PersonalPlaylistsForUser(ctx, user)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}

	publicPlaylists, err = s.playlists.PublicCatalog(ctx)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}

	genreRows, err := s.genres.ListOrdered(ctx)
	if err != nil {
		return nil, nil, nil, nil, nil, err
	}

	genres = make([]string, 0, len(genreRows)+len(tracks))
	for _, g := range genreRows {
		if !slices.Contains(genres, g.Name) {
			genres = append(genres, g.Name)
		}
	}
	for _, t := range tracks {
		if t.Genre != "" && !slices.Contains(genres, t.Genre) {
			genres = append(genres, t.Genre)
		}
	}

	if user != nil {
		lastPlayed, err = s.tracks.FindLastPlayedForUser(ctx, user.ID, tracks)
		if err != nil {
			return nil, nil, nil, nil, nil, err
		}
	}

	return tracks, playlists, publicPlaylists, genres, lastPlayed, nil
}

func (s *CatalogService) RecordPlay(ctx context.Context, track *models.Track, user *models.User) (int, bool, error) {
	if user == nil {
		return int(track.PlayCount), false, nil
	}
	return s.tracks.RecordUniqueUserPlay(ctx, track, user.ID)
}

func (s *CatalogService) UpdateProgress(ctx context.Context, track *models.Track, user *models.User, rawPos float64) (float64, bool, error) {
	if user == nil {
		return rawPos, false, nil
	}
	pos := max(0, rawPos)
	if track.DurationSeconds > 0 && pos > float64(track.DurationSeconds) {
		pos = float64(track.DurationSeconds)
	}
	if err := s.tracks.UpsertUserProgress(ctx, track.ID, user.ID, pos); err != nil {
		return 0, false, err
	}
	return pos, true, nil
}

func (s *CatalogService) CreatePlaylist(ctx context.Context, user *models.User, name string, description *string, isPublic bool, trackIDs []int64, cover *web.Upload) (models.Playlist, error) {
	playlist := models.Playlist{
		UUID:        uuid.NewV7(),
		Name:        name,
		Description: description,
		IsPublic:    isPublic,
	}
	if user != nil {
		playlist.UserID = &user.ID
	}

	if err := s.media.AttachUploadedPlaylistCover(ctx, &playlist, cover); err != nil {
		return models.Playlist{}, err
	}

	if err := s.playlists.CreateWithTracks(ctx, &playlist, trackIDs); err != nil {
		s.media.CleanupPlaylistCover(ctx, playlist)
		return models.Playlist{}, err
	}
	if !isPublic && user != nil && s.listening != nil {
		for _, trackID := range trackIDs {
			_ = s.listening.RecordPlaylistAdd(ctx, user.ID, trackID)
		}
	}
	return playlist, nil
}

func (s *CatalogService) UpdatePlaylist(ctx context.Context, playlist *models.Playlist, name string, description *string, cover *web.Upload) error {
	values := db.Values{
		"name":        name,
		"description": description,
	}
	if err := s.media.UpdatePlaylistCover(ctx, playlist, cover, values); err != nil {
		return err
	}
	return s.playlists.Update(ctx, playlist, values)
}

func (s *CatalogService) DeletePlaylist(ctx context.Context, playlist *models.Playlist) error {
	s.media.CleanupPlaylistCover(ctx, *playlist)
	return s.playlists.Delete(ctx, playlist)
}

func (s *CatalogService) AddTrackToPlaylist(ctx context.Context, playlist *models.Playlist, trackID int64) (added bool, err error) {
	exists, err := s.playlists.HasTrack(ctx, playlist, trackID)
	if err != nil {
		return false, err
	}
	if exists {
		return false, nil
	}
	if err := s.playlists.AttachTrackAtEnd(ctx, playlist, trackID); err != nil {
		return false, err
	}
	if !playlist.IsPublic && playlist.UserID != nil && s.listening != nil {
		_ = s.listening.RecordPlaylistAdd(ctx, *playlist.UserID, trackID)
	}
	return true, nil
}

func (s *CatalogService) RemoveTrackFromPlaylist(ctx context.Context, playlist *models.Playlist, trackID int64) error {
	return s.playlists.DetachTrack(ctx, playlist, trackID)
}

func (s *CatalogService) UploadTrack(ctx context.Context, input UploadTrackInput) (models.Track, error) {
	trackUUID := uuid.NewV7()
	audioExt := strings.ToLower(strings.TrimPrefix(input.Audio.Extension(), "."))
	if audioExt == "" {
		audioExt = "mp3"
	}

	disk := storage.From(ctx)
	audioPath, err := input.Audio.StoreAs(ctx, disk, "tracks", fmt.Sprintf("%s.%s", trackUUID.String(), audioExt))
	if err != nil {
		return models.Track{}, err
	}

	audioMime := normalizeAudioMime(input.Audio.ContentType(), input.Audio.Extension())
	duration := 30
	if input.DurationSeconds != nil && *input.DurationSeconds > 0 {
		duration = *input.DurationSeconds
	}
	byteRate := 0
	waveform := media.DefaultWaveform(input.Title+":"+input.Artist, 64)

	if strings.Contains(audioMime, "wav") {
		if f, openErr := input.Audio.Open(); openErr == nil {
			if info, wavErr := media.InspectWAV(f); wavErr == nil {
				duration = info.DurationSeconds
				byteRate = info.ByteRate
				waveform = info.Waveform
			}
			_ = f.Close()
		}
	}

	chunkSize := media.ComputeChunkSize(input.Audio.Size, duration, input.BufferSeconds, byteRate)

	var artPath *string
	artHash := media.HashSeed(input.Title, input.Artist, input.Album, audioPath)
	if input.CoverArt != nil {
		storedArt, coverHash, err := s.media.StoreCoverArt(ctx, "tracks", trackUUID.String(), input.CoverArt)
		if err != nil {
			_ = disk.Delete(ctx, audioPath)
			return models.Track{}, err
		}
		artPath = &storedArt
		artHash = coverHash
	}

	bpm := 110
	if input.BPM != nil && *input.BPM > 0 {
		bpm = *input.BPM
	}
	accent := "#10b981"
	if input.AccentColor != nil && strings.TrimSpace(*input.AccentColor) != "" {
		accent = strings.TrimSpace(*input.AccentColor)
	}

	track := models.Track{
		UUID:            trackUUID,
		Title:           input.Title,
		Artist:          input.Artist,
		Album:           input.Album,
		Genre:           input.Genre,
		Tags:            db.NewJSON(parseTrackTags(input.Tags)),
		IsPublished:     true,
		DurationSeconds: duration,
		BPM:             bpm,
		AccentColor:     accent,
		ArtHash:         artHash,
		ArtPath:         artPath,
		AudioPath:       audioPath,
		AudioMime:       audioMime,
		FileSize:        input.Audio.Size,
		ChunkSize:       chunkSize,
		BufferSeconds:   input.BufferSeconds,
		Waveform:        db.NewJSON(waveform),
	}

	if err := s.tracks.Create(ctx, &track); err != nil {
		_ = disk.Delete(ctx, audioPath)
		if artPath != nil {
			_ = disk.Delete(ctx, *artPath)
		}
		return models.Track{}, err
	}

	_, _, _ = s.media.PrewarmArtwork(ctx, []models.Track{track})
	return track, nil
}

func (s *CatalogService) UpdateTrack(ctx context.Context, track *models.Track, input UpdateTrackInput) error {
	values := db.Values{
		"title":        input.Title,
		"artist":       input.Artist,
		"album":        input.Album,
		"genre":        input.Genre,
		"bpm":          input.BPM,
		"accent_color": input.AccentColor,
	}
	if input.Tags.Present {
		values["tags"] = db.NewJSON(parseTrackTags(input.Tags.Value))
	}

	if input.AccentColor.Present && input.AccentColor.Value != track.AccentColor && track.ArtPath == nil {
		s.media.InvalidateTrackArtworkCache(ctx, *track)
		values["art_hash"] = media.HashSeed(track.Title, track.Artist, input.AccentColor.Value)
	}

	if input.BufferSeconds.Present {
		byteRate := 0
		if strings.Contains(track.AudioMime, "wav") {
			if f, openErr := storage.From(ctx).ReadStream(ctx, track.AudioPath); openErr == nil {
				if info, wavErr := media.InspectWAV(f); wavErr == nil {
					byteRate = info.ByteRate
				}
				_ = f.Close()
			}
		}
		chunkSize := media.ComputeChunkSize(track.FileSize, track.DurationSeconds, input.BufferSeconds.Value, byteRate)
		values["buffer_seconds"] = input.BufferSeconds.Value
		values["chunk_size"] = chunkSize
	}

	return s.tracks.Update(ctx, track, values)
}

func (s *CatalogService) DeleteTrack(ctx context.Context, track *models.Track) error {
	disk := storage.From(ctx)
	_ = disk.Delete(ctx, track.AudioPath)
	if track.ArtPath != nil && *track.ArtPath != "" {
		_ = disk.Delete(ctx, *track.ArtPath)
	}
	s.media.InvalidateTrackArtworkCache(ctx, *track)
	return s.tracks.Delete(ctx, track)
}

func (s *CatalogService) CreateGenre(ctx context.Context, rawName, description string) (models.Genre, error) {
	name := strings.TrimSpace(rawName)
	slug := s.rbac.Slugify(name)
	if slug == "" {
		return models.Genre{}, entity.NewValidationError("name", "Enter a valid genre name.")
	}

	taken, err := s.genres.ExistsBySlug(ctx, slug)
	if err != nil {
		return models.Genre{}, err
	}
	if taken {
		return models.Genre{}, entity.NewValidationError("name", fmt.Sprintf("Genre %q already exists.", name))
	}

	genre := models.Genre{
		Name:        name,
		Slug:        slug,
		Description: strings.TrimSpace(description),
	}
	if err := s.genres.Create(ctx, &genre); err != nil {
		return models.Genre{}, err
	}
	return genre, nil
}

func (s *CatalogService) UpdateGenre(ctx context.Context, genre *models.Genre, rawName, description string) (string, error) {
	name := strings.TrimSpace(rawName)
	slug := s.rbac.Slugify(name)
	if slug == "" {
		return "", entity.NewValidationError("name", "Enter a valid genre name.")
	}

	dup, err := s.genres.ExistsBySlugExcludingID(ctx, slug, genre.ID)
	if err != nil {
		return "", err
	}
	if dup {
		return "", entity.NewValidationError("name", fmt.Sprintf("Genre %q already exists.", name))
	}

	return name, s.genres.UpdateAndRenameTracks(ctx, genre, name, slug, strings.TrimSpace(description))
}

func (s *CatalogService) DeleteGenre(ctx context.Context, genre *models.Genre) error {
	return s.genres.Delete(ctx, genre)
}

func parseTrackTags(raw string) []string {
	parts := strings.Split(raw, ",")
	seen := make(map[string]struct{}, len(parts))
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		tag := strings.ToLower(strings.TrimSpace(strings.TrimPrefix(strings.TrimSpace(p), "#")))
		if tag == "" {
			continue
		}
		if _, dup := seen[tag]; dup {
			continue
		}
		seen[tag] = struct{}{}
		out = append(out, tag)
		if len(out) >= 20 {
			break
		}
	}
	return out
}

func normalizeAudioMime(detected, ext string) string {
	switch strings.ToLower(ext) {
	case "wav":
		return "audio/wav"
	case "mp3":
		return "audio/mpeg"
	case "ogg":
		return "audio/ogg"
	case "m4a", "aac", "mp4":
		return "audio/mp4"
	case "flac":
		return "audio/flac"
	case "webm":
		return "audio/webm"
	}
	if strings.Contains(detected, "wav") {
		return "audio/wav"
	}
	return cmp.Or(detected, "audio/wav")
}
