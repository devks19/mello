package trackstreams

import (
	"cmp"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/models"
	"app/policies"
	"app/services"
	"app/support/media"
)

func WebShow(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.GuestCanRead("tracks.stream")); err != nil {
		return web.Fail(err)
	}

	return Show(r)
}

func Show(r *web.Request) *web.Response {
	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Media.EnsureTrackAudio(r, &track); err != nil {
		return web.Fail(err)
	}

	disk := storage.From(r)
	file, err := disk.ReadStream(r, track.AudioPath)
	if err != nil {
		return web.Fail(err)
	}
	fileSize := file.Size
	if fileSize <= 0 {
		file.Close()
		return web.Abort(http.StatusNotFound)
	}

	maxChunk := int64(cmp.Or(track.ChunkSize, media.DefaultChunk))
	contentType := cmp.Or(track.AudioMime, "audio/wav")
	bufferSecs := cmp.Or(track.BufferSeconds, 2)
	rangeHeader := strings.TrimSpace(r.Header.Get("Range"))

	if rangeHeader == "" {
		return streamFullInChunks(r, file, fileSize, maxChunk, contentType, bufferSecs)
	}

	start, end, ok := parseByteRange(rangeHeader, fileSize)
	if !ok {
		file.Close()
		return web.Abort(http.StatusRequestedRangeNotSatisfiable).
			WithHeader("Content-Range", fmt.Sprintf("bytes */%d", fileSize)).
			WithHeader("Accept-Ranges", "bytes")
	}

	// Cap every range response to maxChunk so clients load audio progressively in bounded chunks.
	if end-start+1 > maxChunk {
		end = start + maxChunk - 1
	}
	chunkLen := end - start + 1
	chunkIndex := start / maxChunk
	chunkTotal := (fileSize + maxChunk - 1) / maxChunk

	if _, err := file.Seek(start, io.SeekStart); err != nil {
		file.Close()
		return web.Fail(err)
	}

	r.AfterResponse(func() { _ = file.Close() })

	return web.Stream(func(w io.Writer) error {
		return copyChunked(r, w, io.LimitReader(file, chunkLen), 16*1024)
	}).
		WithStatus(http.StatusPartialContent).
		WithHeader("Content-Type", contentType).
		WithHeader("Accept-Ranges", "bytes").
		WithHeader("Content-Range", fmt.Sprintf("bytes %d-%d/%d", start, end, fileSize)).
		WithHeader("Content-Length", strconv.FormatInt(chunkLen, 10)).
		WithHeader("X-Chunk-Index", strconv.FormatInt(chunkIndex, 10)).
		WithHeader("X-Chunk-Total", strconv.FormatInt(chunkTotal, 10)).
		WithHeader("X-Chunk-Size", strconv.FormatInt(chunkLen, 10)).
		WithHeader("X-Buffer-Seconds", strconv.Itoa(bufferSecs)).
		WithHeader("X-Stream-Mode", "chunked-range").
		WithHeader("Cache-Control", "public, max-age=3600")
}

func streamFullInChunks(r *web.Request, file *storage.File, fileSize, maxChunk int64, contentType string, bufferSecs int) *web.Response {
	r.AfterResponse(func() { _ = file.Close() })

	chunkTotal := (fileSize + maxChunk - 1) / maxChunk

	return web.Stream(func(w io.Writer) error {
		return copyChunked(r, w, file, int(maxChunk))
	}).
		WithHeader("Content-Type", contentType).
		WithHeader("Accept-Ranges", "bytes").
		WithHeader("Content-Length", strconv.FormatInt(fileSize, 10)).
		WithHeader("X-Chunk-Total", strconv.FormatInt(chunkTotal, 10)).
		WithHeader("X-Chunk-Size", strconv.FormatInt(maxChunk, 10)).
		WithHeader("X-Buffer-Seconds", strconv.Itoa(bufferSecs)).
		WithHeader("X-Stream-Mode", "chunked-stream").
		WithHeader("Cache-Control", "public, max-age=3600")
}

func copyChunked(r *web.Request, w io.Writer, src io.Reader, bufSize int) error {
	buf := make([]byte, bufSize)
	for {
		if err := r.Err(); err != nil {
			return err
		}
		n, readErr := src.Read(buf)
		if n > 0 {
			if _, writeErr := w.Write(buf[:n]); writeErr != nil {
				return writeErr
			}
		}
		if errors.Is(readErr, io.EOF) {
			return nil
		}
		if readErr != nil {
			return readErr
		}
	}
}

func parseByteRange(header string, total int64) (int64, int64, bool) {
	if !strings.HasPrefix(header, "bytes=") {
		return 0, 0, false
	}

	spec := strings.TrimSpace(strings.TrimPrefix(header, "bytes="))
	if spec == "" || strings.Contains(spec, ",") {
		return 0, 0, false
	}

	startStr, endStr, found := strings.Cut(spec, "-")
	if !found {
		return 0, 0, false
	}

	if startStr == "" {
		suffix, err := strconv.ParseInt(endStr, 10, 64)
		if err != nil || suffix <= 0 {
			return 0, 0, false
		}
		start := max(0, total-suffix)
		return start, total - 1, true
	}

	start, err := strconv.ParseInt(startStr, 10, 64)
	if err != nil || start < 0 || start >= total {
		return 0, 0, false
	}

	if endStr == "" {
		return start, total - 1, true
	}

	end, err := strconv.ParseInt(endStr, 10, 64)
	if err != nil || end < start {
		return 0, 0, false
	}
	if end >= total {
		end = total - 1
	}

	return start, end, true
}
