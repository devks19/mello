package service

import (
	"context"
	"fmt"
	"io"
	"strings"
	"sync"
	"sync/atomic"
	"time"

	"go.laravel.com/cache"
	"go.laravel.com/db"
	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/entity"
	"app/models"
	"app/repository"
	"app/support/media"
)

type MediaService struct {
	tracks *repository.TrackRepository
}

func NewMediaService(tracks *repository.TrackRepository) *MediaService {
	return &MediaService{tracks: tracks}
}

func (s *MediaService) ArtworkVariant(raw string) (string, int) {
	if raw == "thumb" {
		return "thumb", 96
	}
	return "cover", 400
}

func (s *MediaService) StoreCoverArt(ctx context.Context, kind, entityUUID string, upload *web.Upload) (string, string, error) {
	if upload == nil {
		return "", "", nil
	}

	ext := strings.ToLower(strings.TrimPrefix(upload.Extension(), "."))
	if ext == "" {
		ext = "png"
	}

	disk := storage.From(ctx)
	dir := fmt.Sprintf("artworks/%s", kind)
	filename := fmt.Sprintf("%s.%s", entityUUID, ext)
	storedPath, err := upload.StoreAs(ctx, disk, dir, filename)
	if err != nil {
		return "", "", err
	}

	hash := media.HashSeed(kind, entityUUID, storedPath, fmt.Sprintf("%d", upload.Size))
	if f, openErr := upload.Open(); openErr == nil {
		if raw, readErr := io.ReadAll(io.LimitReader(f, 12<<20)); readErr == nil && len(raw) > 0 {
			hash = media.HashBytes(raw)
		}
		_ = f.Close()
	}

	return storedPath, hash, nil
}

func (s *MediaService) GetCachedArtwork(ctx context.Context, track models.Track, rawVariant string) (entity.CachedArtwork, bool, error) {
	variant, px := s.ArtworkVariant(rawVariant)
	key := s.trackArtworkCacheKey(track, variant)
	seed := fmt.Sprintf("%s:%s:%s", track.ArtHash, track.Title, track.Artist)
	return s.getOrBuildArtwork(ctx, key, track.ArtPath, seed, track.AccentColor, variant, px)
}

func (s *MediaService) GetCachedPlaylistArtwork(ctx context.Context, playlist models.Playlist, rawVariant string) (entity.CachedArtwork, bool, error) {
	variant, px := s.ArtworkVariant(rawVariant)
	key := s.playlistArtworkCacheKey(playlist, variant)
	seed := fmt.Sprintf("playlist:%s:%s:%s", playlist.UUID.String(), playlist.ArtHash, playlist.Name)
	return s.getOrBuildArtwork(ctx, key, playlist.ArtPath, seed, "#10b981", variant, px)
}

func (s *MediaService) getOrBuildArtwork(ctx context.Context, key string, artPath *string, fallbackSeed, accentColor, variant string, px int) (entity.CachedArtwork, bool, error) {
	if cached, ok, err := cache.Get[entity.CachedArtwork](ctx, key); err == nil && ok {
		return cached, true, nil
	}

	var data []byte
	var etag string
	var err error

	if artPath != nil && *artPath != "" {
		src, readErr := storage.GetWithLimit(ctx, *artPath, 16<<20)
		if readErr == nil {
			data, etag, err = media.ResizeCoverPNG(src, px)
		}
	}

	if len(data) == 0 {
		data, etag, err = media.GenerateArtworkPNG(fallbackSeed, accentColor, px)
	}
	if err != nil {
		return entity.CachedArtwork{}, false, err
	}

	art := entity.CachedArtwork{
		Data:    data,
		ETag:    etag,
		Variant: variant,
		Size:    px,
		Bytes:   len(data),
	}

	if err := cache.Put(ctx, key, art, 24*time.Hour); err != nil {
		return art, false, nil
	}

	return art, false, nil
}

func (s *MediaService) InvalidateTrackArtworkCache(ctx context.Context, track models.Track) {
	_ = cache.Forget(ctx, s.trackArtworkCacheKey(track, "thumb"))
	_ = cache.Forget(ctx, s.trackArtworkCacheKey(track, "cover"))
}

func (s *MediaService) InvalidatePlaylistArtworkCache(ctx context.Context, playlist models.Playlist) {
	_ = cache.Forget(ctx, s.playlistArtworkCacheKey(playlist, "thumb"))
	_ = cache.Forget(ctx, s.playlistArtworkCacheKey(playlist, "cover"))
}

func (s *MediaService) AttachUploadedPlaylistCover(ctx context.Context, playlist *models.Playlist, upload *web.Upload) error {
	playlist.ArtHash = media.HashSeed("playlist", playlist.UUID.String(), playlist.Name)
	if upload == nil {
		return nil
	}

	storedPath, hash, err := s.StoreCoverArt(ctx, "playlists", playlist.UUID.String(), upload)
	if err != nil {
		return err
	}
	playlist.ArtPath = &storedPath
	playlist.ArtHash = hash
	return nil
}

func (s *MediaService) UpdatePlaylistCover(ctx context.Context, playlist *models.Playlist, upload *web.Upload, values db.Values) error {
	if upload == nil {
		return nil
	}

	storedPath, hash, err := s.StoreCoverArt(ctx, "playlists", playlist.UUID.String(), upload)
	if err != nil {
		return err
	}

	if playlist.ArtPath != nil && *playlist.ArtPath != "" && *playlist.ArtPath != storedPath {
		_ = storage.Delete(ctx, *playlist.ArtPath)
	}
	s.InvalidatePlaylistArtworkCache(ctx, *playlist)

	values["art_path"] = storedPath
	values["art_hash"] = hash
	return nil
}

func (s *MediaService) CleanupPlaylistCover(ctx context.Context, playlist models.Playlist) {
	if playlist.ArtPath != nil && *playlist.ArtPath != "" {
		_ = storage.Delete(ctx, *playlist.ArtPath)
	}
	s.InvalidatePlaylistArtworkCache(ctx, playlist)
}

func (s *MediaService) PrewarmArtwork(ctx context.Context, tracks []models.Track) (hits int, generated int, err error) {
	type job struct {
		track   models.Track
		variant string
	}

	jobs := make(chan job, len(tracks)*2)
	for _, t := range tracks {
		jobs <- job{track: t, variant: "thumb"}
		jobs <- job{track: t, variant: "cover"}
	}
	close(jobs)

	var hitCount atomic.Int64
	var genCount atomic.Int64
	var firstErr error
	var errOnce sync.Once

	workers := min(4, max(1, len(tracks)))
	var wg sync.WaitGroup
	for range workers {
		wg.Go(func() {
			for j := range jobs {
				if ctx.Err() != nil {
					return
				}
				_, hit, err := s.GetCachedArtwork(ctx, j.track, j.variant)
				if err != nil {
					errOnce.Do(func() { firstErr = err })
					return
				}
				if hit {
					hitCount.Add(1)
				} else {
					genCount.Add(1)
				}
			}
		})
	}
	wg.Wait()

	return int(hitCount.Load()), int(genCount.Load()), firstErr
}

func (s *MediaService) EnsureTrackAudio(ctx context.Context, track *models.Track) error {
	exists, err := storage.Exists(ctx, track.AudioPath)
	if err != nil {
		return fmt.Errorf("service: checking track audio: %w", err)
	}
	if exists && track.FileSize > 0 {
		return nil
	}

	wav, waveform := media.GenerateWAV(media.TrackSpec{
		Seed:            fmt.Sprintf("%s-%s-%d", track.Title, track.Artist, track.BPM),
		BPM:             track.BPM,
		DurationSeconds: track.DurationSeconds,
		WaveformBars:    64,
	})

	if err := storage.Put(ctx, track.AudioPath, wav); err != nil {
		return fmt.Errorf("service: storing track audio: %w", err)
	}

	if track.FileSize != int64(len(wav)) || len(track.Waveform.V) == 0 {
		track.FileSize = int64(len(wav))
		track.Waveform = db.NewJSON(waveform)
		if track.ID > 0 {
			_ = s.tracks.Update(ctx, track, db.Values{
				"file_size": track.FileSize,
				"waveform":  track.Waveform,
			})
		}
	}

	return nil
}

func (s *MediaService) trackArtworkCacheKey(track models.Track, variant string) string {
	return fmt.Sprintf("artwork:track:%s:%s:%s", track.UUID.String(), variant, track.ArtHash)
}

func (s *MediaService) playlistArtworkCacheKey(playlist models.Playlist, variant string) string {
	return fmt.Sprintf("artwork:playlist:%s:%s:%s", playlist.UUID.String(), variant, playlist.ArtHash)
}
