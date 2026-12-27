package media

import (
	"bytes"
	"image/png"
	"testing"
)

func TestGenerateWAVIsAlignedAndValid(t *testing.T) {
	wav, waveform := GenerateWAV(TrackSpec{
		Seed:            "midnight-pulse",
		BPM:             118,
		DurationSeconds: 4,
		WaveformBars:    64,
	})

	wantBytes := WAVHeaderSize + SampleRate*4*FrameBytes
	if len(wav) != wantBytes {
		t.Fatalf("got %d bytes, want %d", len(wav), wantBytes)
	}
	if string(wav[0:4]) != "RIFF" || string(wav[8:12]) != "WAVE" {
		t.Fatalf("invalid RIFF/WAVE header")
	}
	if DefaultChunk%FrameBytes != 0 {
		t.Fatalf("chunk size %d must align with %d-byte stereo frames", DefaultChunk, FrameBytes)
	}
	if len(waveform) != 64 {
		t.Fatalf("got %d waveform bars, want 64", len(waveform))
	}

	info, err := InspectWAV(bytes.NewReader(wav))
	if err != nil {
		t.Fatalf("InspectWAV failed: %v", err)
	}
	if info.DurationSeconds != 4 || info.SampleRate != SampleRate || info.Channels != Channels {
		t.Fatalf("unexpected WAVInfo: %+v", info)
	}
}

func TestGenerateAndResizeArtworkPNGProducesValidImages(t *testing.T) {
	data, etag, err := GenerateArtworkPNG("midnight-pulse", "#8b5cf6", 200)
	if err != nil {
		t.Fatal(err)
	}
	if etag == "" {
		t.Fatal("expected non-empty ETag")
	}

	thumb, thumbEtag, err := ResizeCoverPNG(data, 96)
	if err != nil {
		t.Fatal(err)
	}
	if thumbEtag == "" {
		t.Fatal("expected non-empty resized ETag")
	}

	img, err := png.Decode(bytes.NewReader(thumb))
	if err != nil {
		t.Fatalf("failed to decode resized PNG: %v", err)
	}
	if img.Bounds().Dx() != 96 || img.Bounds().Dy() != 96 {
		t.Fatalf("got %dx%d, want 96x96", img.Bounds().Dx(), img.Bounds().Dy())
	}
}
