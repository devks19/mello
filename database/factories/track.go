package factories

import (
	"fmt"
	"time"
	"uuid"

	"go.laravel.com/db"
	"go.laravel.com/factory"

	"app/models"
	"app/support/media"
)

var Track = factory.New(func(fake *factory.Faker) models.Track {
	title := fake.Words(3)
	artist := fake.Name()
	bpm := 112
	duration := 6
	bufferSeconds := 2
	trackUUID := uuid.NewV7()
	slug := media.HashSeed(title, artist)
	now := time.Now().UTC()
	waveform := make([]int, 64)
	for i := range waveform {
		waveform[i] = 30 + (i*11)%65
	}

	return models.Track{
		UUID:            trackUUID,
		Title:           title,
		Artist:          artist,
		Album:           fake.Words(2),
		Genre:           "Synthwave",
		Tags:            db.NewJSON([]string{"synth", "retro", "melodic"}),
		Language:        "en",
		Mood:            "energetic",
		IsPublished:     true,
		ReleasedAt:      &now,
		DurationSeconds: duration,
		BPM:             bpm,
		AccentColor:     "#6366f1",
		ArtHash:         slug,
		AudioPath:       fmt.Sprintf("tracks/%s.wav", trackUUID.String()),
		AudioMime:       "audio/wav",
		FileSize:        int64(media.WAVHeaderSize + media.SampleRate*duration*media.FrameBytes),
		ChunkSize:       media.DefaultChunk,
		BufferSeconds:   bufferSeconds,
		Waveform:        db.NewJSON(waveform),
	}
})
