package feature_test

import (
	"fmt"
	"net/http"
	"strings"
	"sync"
	"testing"

	"go.laravel.com/laraveltest"

	"app/database/factories"
	"app/support/media"
	"app/tests"
)

func TestAudioStreamsInBoundedRangeChunks(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	track := client.Create(factories.Track) // 6s WAV ~= 529 KB (> 8 chunks of 64 KB)

	res := client.WithHeader("Range", "bytes=0-").
		Get(fmt.Sprintf("/api/tracks/%s/stream", track.UUID.String())).
		AssertStatus(http.StatusPartialContent).
		AssertHeader("Content-Type", "audio/wav").
		AssertHeader("Accept-Ranges", "bytes").
		AssertHeader("X-Stream-Mode", "chunked-range").
		AssertHeader("X-Chunk-Index", "0").
		AssertHeaderContains("Content-Range", "bytes 0-65535/")

	if len(res.Body) != media.DefaultChunk {
		t.Fatalf("got %d bytes in first chunk, want %d (must not load full song at once)", len(res.Body), media.DefaultChunk)
	}
	if !strings.HasPrefix(res.Body, "RIFF") {
		t.Fatalf("expected WAV RIFF header at start of chunk 0")
	}
}

func TestAudioStreamsMiddleChunkAndRejectsInvalidRange(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	track := client.Create(factories.Track)

	res := client.WithHeader("Range", "bytes=65536-131071").
		Get(fmt.Sprintf("/api/tracks/%s/stream", track.UUID.String())).
		AssertStatus(http.StatusPartialContent).
		AssertHeader("X-Chunk-Index", "1").
		AssertHeaderContains("Content-Range", "bytes 65536-131071/")

	if len(res.Body) != media.DefaultChunk {
		t.Fatalf("got %d bytes in chunk 1, want %d", len(res.Body), media.DefaultChunk)
	}

	client.WithHeader("Range", "bytes=999999999-").
		Get(fmt.Sprintf("/api/tracks/%s/stream", track.UUID.String())).
		AssertStatus(http.StatusRequestedRangeNotSatisfiable).
		AssertHeaderContains("Content-Range", "bytes */")
}

func TestConcurrentStreamsAndTrackSwitching(t *testing.T) {
	client := tests.New(t, laraveltest.FakeDisk("local"))
	tracks := client.CreateMany(3, factories.Track)

	var wg sync.WaitGroup
	for i := range 6 {
		track := tracks[i%len(tracks)]
		rangeHeader := fmt.Sprintf("bytes=%d-%d", (i%3)*media.DefaultChunk, ((i%3)+1)*media.DefaultChunk-1)
		wg.Go(func() {
			res := client.WithHeader("Range", rangeHeader).
				Get(fmt.Sprintf("/api/tracks/%s/stream", track.UUID.String()))
			if res.Status != http.StatusPartialContent {
				t.Errorf("concurrent stream for track %s returned %d, want 206", track.UUID.String(), res.Status)
			}
			if len(res.Body) != media.DefaultChunk {
				t.Errorf("concurrent stream chunk len = %d, want %d", len(res.Body), media.DefaultChunk)
			}
		})
	}
	wg.Wait()
}
