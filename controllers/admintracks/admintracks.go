package admintracks

import (
	"fmt"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/queue"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/jobs"
	"app/models"
	"app/policies"
	"app/service"
	"app/services"
)

type StoreTrack struct {
	Title           string      `json:"title"`
	Artist          string      `json:"artist"`
	Album           string      `json:"album"`
	Genre           string      `json:"genre"`
	Tags            string      `json:"tags"`
	BPM             *int        `json:"bpm"`
	AccentColor     *string     `json:"accent_color"`
	BufferSeconds   int         `json:"buffer_seconds"`
	DurationSeconds *int        `json:"duration_seconds"`
	Audio           *web.Upload `json:"audio"`
	CoverArt        *web.Upload `json:"cover_art"`
}

func (f *StoreTrack) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Required, rule.Min(2), rule.Max(160)),
		rule.Field(&f.Artist, rule.Required, rule.Min(2), rule.Max(160)),
		rule.Field(&f.Album, rule.Required, rule.Min(1), rule.Max(160)),
		rule.Field(&f.Genre, rule.Required, rule.Min(2), rule.Max(60)),
		rule.Field(&f.Tags, rule.Max(500)),
		rule.Field(&f.BPM, rule.Min(40), rule.Max(240)),
		rule.Field(&f.AccentColor, rule.Regex("^#[0-9a-fA-F]{6}$").Message("Enter a valid 6-digit hex color like #10b981.")),
		rule.Field(&f.BufferSeconds, rule.Required, rule.Min(1), rule.Max(30)),
		rule.Field(&f.DurationSeconds, rule.Min(1), rule.Max(36000)),
		rule.Field(&f.Audio,
			rule.Required.Message("Please select an audio file to upload."),
			rule.File,
			rule.Mimes(
				"audio/*", "audio/wav", "audio/x-wav", "audio/mpeg", "audio/mp4", "audio/ogg",
				"audio/webm", "application/ogg", "wav", "mp3", "ogg", "m4a", "aac", "flac", "webm",
			).Message("Unsupported audio format. Choose WAV, MP3, OGG, M4A, AAC, FLAC, or WebM."),
			rule.Max(51200).Message("Audio file must not exceed 50 MB."),
		),
		rule.Field(&f.CoverArt,
			rule.Image.Message("Cover art must be a valid PNG, JPG, or GIF image."),
			rule.Mimes("png", "jpg", "jpeg", "gif").Message("Cover art must be PNG, JPG, or GIF."),
			rule.Max(10240).Message("Cover art must not exceed 10 MB."),
		),
	)
}

type UpdateTrack struct {
	Title         validation.Sometimes[string] `json:"title"`
	Artist        validation.Sometimes[string] `json:"artist"`
	Album         validation.Sometimes[string] `json:"album"`
	Genre         validation.Sometimes[string] `json:"genre"`
	Tags          validation.Sometimes[string] `json:"tags"`
	BPM           validation.Sometimes[int]    `json:"bpm"`
	AccentColor   validation.Sometimes[string] `json:"accent_color"`
	BufferSeconds validation.Sometimes[int]    `json:"buffer_seconds"`
}

func (f *UpdateTrack) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Title, rule.Required, rule.Min(2), rule.Max(160)),
		rule.Field(&f.Artist, rule.Required, rule.Min(2), rule.Max(160)),
		rule.Field(&f.Album, rule.Required, rule.Min(1), rule.Max(160)),
		rule.Field(&f.Genre, rule.Required, rule.Min(2), rule.Max(60)),
		rule.Field(&f.Tags, rule.Max(500)),
		rule.Field(&f.BPM, rule.Required, rule.Min(40), rule.Max(240)),
		rule.Field(&f.AccentColor, rule.Required, rule.Regex("^#[0-9a-fA-F]{6}$").Message("Enter a valid 6-digit hex color like #10b981.")),
		rule.Field(&f.BufferSeconds, rule.Required, rule.Min(1), rule.Max(30)),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasAnyPermission("tracks.upload", "tracks.update", "tracks.delete")); err != nil {
		return web.Fail(err)
	}

	tracks, genres, playlists, err := services.From(r).Admin.UploadsData(r, models.CurrentUser(r))
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Admin/Uploads", inertia.Props{
		"tracks":    tracks,
		"genres":    genres,
		"playlists": playlists,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("tracks.upload")); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[StoreTrack]()
	if err != nil {
		return web.Fail(err)
	}

	track, err := services.From(r).Catalog.UploadTrack(r, service.UploadTrackInput{
		Title:           form.Title,
		Artist:          form.Artist,
		Album:           form.Album,
		Genre:           form.Genre,
		Tags:            form.Tags,
		BPM:             form.BPM,
		AccentColor:     form.AccentColor,
		BufferSeconds:   form.BufferSeconds,
		DurationSeconds: form.DurationSeconds,
		Audio:           form.Audio,
		CoverArt:        form.CoverArt,
	})
	if err != nil {
		return web.Fail(err)
	}

	_, _ = queue.Dispatch(r, jobs.CalculateTrackSimilarity{TrackID: track.ID})

	inertia.Flash(r, "toast", fmt.Sprintf("Uploaded %q (%ds buffer per chunk).", track.Title, track.BufferSeconds))
	return web.RedirectRoute("admin.uploads.index")
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("tracks.update")); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[UpdateTrack]()
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Catalog.UpdateTrack(r, &track, service.UpdateTrackInput{
		Title:         form.Title,
		Artist:        form.Artist,
		Album:         form.Album,
		Genre:         form.Genre,
		Tags:          form.Tags,
		BPM:           form.BPM,
		AccentColor:   form.AccentColor,
		BufferSeconds: form.BufferSeconds,
	}); err != nil {
		return web.Fail(err)
	}

	_, _ = queue.Dispatch(r, jobs.CalculateTrackSimilarity{TrackID: track.ID})

	inertia.Flash(r, "toast", fmt.Sprintf("Updated %q.", track.Title))
	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, policies.HasPermission("tracks.delete")); err != nil {
		return web.Fail(err)
	}

	track, err := model.FromRoute[models.Track](r)
	if err != nil {
		return web.Fail(err)
	}

	if err := services.From(r).Catalog.DeleteTrack(r, &track); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "toast", fmt.Sprintf("Deleted %q.", track.Title))
	return web.Back()
}
