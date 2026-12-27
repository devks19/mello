package seeders

import (
	"context"
	"fmt"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/model"
	"go.laravel.com/storage"

	"app/models"
	"app/services"
	"app/support/media"
)

type trackPreset struct {
	Title           string
	Artist          string
	Album           string
	Genre           string
	Language        string
	Mood            string
	Tags            []string
	DaysAgo         int
	DurationSeconds int
	BPM             int
	BufferSeconds   int
	AccentColor     string
}

var curatedTracks = []trackPreset{
	{Title: "Neon Horizon", Artist: "Kairo Pulse", Album: "Afterglow Sessions", Genre: "Synthwave", Language: "en", Mood: "energetic", Tags: []string{"synth", "retro", "night-drive", "arpeggio"}, DaysAgo: 5, DurationSeconds: 16, BPM: 118, BufferSeconds: 2, AccentColor: "#f43f5e"},
	{Title: "Velvet Rain", Artist: "Nora Lin", Album: "Midnight Static", Genre: "Lo-Fi Chill", Language: "instrumental", Mood: "calm", Tags: []string{"lofi", "rain", "study", "chill"}, DaysAgo: 18, DurationSeconds: 15, BPM: 86, BufferSeconds: 3, AccentColor: "#06b6d4"},
	{Title: "Glass Skyline", Artist: "Milo Vance", Album: "Suburban Echoes", Genre: "Electronic", Language: "en", Mood: "uplifting", Tags: []string{"electronic", "modular", "groove", "night-drive"}, DaysAgo: 10, DurationSeconds: 18, BPM: 124, BufferSeconds: 2, AccentColor: "#8b5cf6"},
	{Title: "Amber Drift", Artist: "Sora Takahashi", Album: "Tape Memories", Genre: "Ambient", Language: "ja", Mood: "calm", Tags: []string{"ambient", "warm", "tape", "study"}, DaysAgo: 40, DurationSeconds: 14, BPM: 92, BufferSeconds: 3, AccentColor: "#f59e0b"},
	{Title: "Cobalt Nocturne", Artist: "Elena Rostova", Album: "Blue Hour", Genre: "Jazzhop", Language: "instrumental", Mood: "focused", Tags: []string{"jazz", "chill", "groove", "study"}, DaysAgo: 25, DurationSeconds: 16, BPM: 98, BufferSeconds: 2, AccentColor: "#3b82f6"},
	{Title: "Solaris Circuit", Artist: "Apex Analog", Album: "Modular Dawn", Genre: "House", Language: "en", Mood: "energetic", Tags: []string{"dance", "modular", "groove", "synth"}, DaysAgo: 3, DurationSeconds: 18, BPM: 126, BufferSeconds: 2, AccentColor: "#10b981"},
	{Title: "Paper Satellites", Artist: "The Quiet Room", Album: "Soft Telemetry", Genre: "Indie Synth", Language: "en", Mood: "melancholic", Tags: []string{"indie", "synth", "warm", "retro"}, DaysAgo: 14, DurationSeconds: 15, BPM: 108, BufferSeconds: 3, AccentColor: "#ec4899"},
	{Title: "Deep Orbit", Artist: "Vespera", Album: "Zero Latency", Genre: "Deep Focus", Language: "instrumental", Mood: "focused", Tags: []string{"focus", "ambient", "study", "electronic"}, DaysAgo: 7, DurationSeconds: 17, BPM: 104, BufferSeconds: 2, AccentColor: "#6366f1"},
}

func music(ctx context.Context) error {
	svc := services.From(ctx)
	if err := svc.Catalog.EnsureGenresSeeded(ctx); err != nil {
		return err
	}

	existing, err := model.Query[models.Track]().Count(ctx)
	if err != nil {
		return err
	}
	if existing > 0 {
		return nil
	}

	tracks := make([]models.Track, 0, len(curatedTracks))
	for _, preset := range curatedTracks {
		trackUUID := uuid.NewV7()
		hash := media.HashSeed(preset.Title, preset.Artist, preset.Album)
		audioPath := fmt.Sprintf("tracks/%s.wav", trackUUID.String())
		wav, waveform := media.GenerateWAV(media.TrackSpec{
			Seed:            fmt.Sprintf("%s-%s-%d", preset.Title, preset.Artist, preset.BPM),
			BPM:             preset.BPM,
			DurationSeconds: preset.DurationSeconds,
			WaveformBars:    64,
		})

		if err := storage.Put(ctx, audioPath, wav); err != nil {
			return err
		}

		chunkSize := media.ComputeChunkSize(int64(len(wav)), preset.DurationSeconds, preset.BufferSeconds, media.SampleRate*media.FrameBytes)

		releasedAt := time.Now().UTC().AddDate(0, 0, -preset.DaysAgo)
		track := models.Track{
			UUID:            trackUUID,
			Title:           preset.Title,
			Artist:          preset.Artist,
			Album:           preset.Album,
			Genre:           preset.Genre,
			Tags:            db.NewJSON(preset.Tags),
			Language:        preset.Language,
			Mood:            preset.Mood,
			IsPublished:     true,
			ReleasedAt:      &releasedAt,
			DurationSeconds: preset.DurationSeconds,
			BPM:             preset.BPM,
			AccentColor:     preset.AccentColor,
			ArtHash:         hash,
			AudioPath:       audioPath,
			AudioMime:       "audio/wav",
			FileSize:        int64(len(wav)),
			ChunkSize:       chunkSize,
			BufferSeconds:   preset.BufferSeconds,
			Waveform:        db.NewJSON(waveform),
		}
		if err := model.Create(ctx, &track); err != nil {
			return err
		}

		tracks = append(tracks, track)
	}

	if _, _, err := svc.Media.PrewarmArtwork(ctx, tracks); err != nil {
		return err
	}
	if err := svc.ContentSimilarity.RecalculateAll(ctx); err != nil {
		return err
	}

	desc1 := "Warm synthwave and deep focus grooves for concurrent coding sessions."
	lateNight := models.Playlist{
		UUID:        uuid.NewV7(),
		Name:        "Late Night Coding",
		Description: &desc1,
		IsPublic:    true,
	}
	if err := model.Create(ctx, &lateNight); err != nil {
		return err
	}
	if err := model.AttachWith(ctx, &lateNight, map[int64]db.Values{
		tracks[0].ID: {"position": 1},
		tracks[2].ID: {"position": 2},
		tracks[4].ID: {"position": 3},
		tracks[7].ID: {"position": 4},
	}, "tracks"); err != nil {
		return err
	}

	desc2 := "Downtempo lo-fi and ambient textures streamed chunk-by-chunk."
	chillMix := models.Playlist{
		UUID:        uuid.NewV7(),
		Name:        "Lo-Fi & Chill",
		Description: &desc2,
		IsPublic:    true,
	}
	if err := model.Create(ctx, &chillMix); err != nil {
		return err
	}
	return model.AttachWith(ctx, &chillMix, map[int64]db.Values{
		tracks[1].ID: {"position": 1},
		tracks[3].ID: {"position": 2},
		tracks[6].ID: {"position": 3},
	}, "tracks")
}
