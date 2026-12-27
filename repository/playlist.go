package repository

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type PlaylistRepository struct{}

func NewPlaylistRepository() *PlaylistRepository {
	return &PlaylistRepository{}
}

func (r *PlaylistRepository) PersonalForUser(ctx context.Context, userID int64) ([]models.Playlist, error) {
	return model.Query[models.Playlist]().
		WhereEq("user_id", userID).
		WhereEq("is_public", false).
		WithCount("tracks").
		WithWhere("tracks", func(q *model.Builder[models.PlaylistTrack]) *model.Builder[models.PlaylistTrack] {
			return q.OrderBy("playlist_track.position").OrderBy("playlist_track.created_at")
		}).
		OrderBy("id").
		Get(ctx)
}

func (r *PlaylistRepository) PublicCatalog(ctx context.Context) ([]models.Playlist, error) {
	return model.Query[models.Playlist]().
		WhereEq("is_public", true).
		WithCount("tracks").
		WithWhere("tracks", func(q *model.Builder[models.PlaylistTrack]) *model.Builder[models.PlaylistTrack] {
			return q.OrderBy("playlist_track.position").OrderBy("playlist_track.created_at")
		}).
		OrderBy("id").
		Get(ctx)
}

func (r *PlaylistRepository) CountPublic(ctx context.Context) (int, error) {
	return model.Query[models.Playlist]().WhereEq("is_public", true).Count(ctx)
}

func (r *PlaylistRepository) CreateWithTracks(ctx context.Context, playlist *models.Playlist, trackIDs []int64) error {
	return db.Transaction(ctx, func(tx context.Context) error {
		if err := model.Create(tx, playlist); err != nil {
			return err
		}
		if len(trackIDs) == 0 {
			return nil
		}

		attach := make(map[int64]db.Values, len(trackIDs))
		for i, id := range trackIDs {
			attach[id] = db.Values{"position": i + 1}
		}
		return model.AttachWith(tx, playlist, attach, "tracks")
	})
}

func (r *PlaylistRepository) Update(ctx context.Context, playlist *models.Playlist, values db.Values) error {
	return model.Update(ctx, playlist, values)
}

func (r *PlaylistRepository) Delete(ctx context.Context, playlist *models.Playlist) error {
	return model.Delete(ctx, playlist)
}

func (r *PlaylistRepository) HasTrack(ctx context.Context, playlist *models.Playlist, trackID int64) (bool, error) {
	return model.Related[models.Track](playlist, "tracks").WhereEq("id", trackID).Exists(ctx)
}

func (r *PlaylistRepository) AttachTrackAtEnd(ctx context.Context, playlist *models.Playlist, trackID int64) error {
	count, err := model.Related[models.Track](playlist, "tracks").Count(ctx)
	if err != nil {
		return err
	}

	return model.AttachWith(ctx, playlist, map[int64]db.Values{
		trackID: {"position": count + 1},
	}, "tracks")
}

func (r *PlaylistRepository) DetachTrack(ctx context.Context, playlist *models.Playlist, trackID int64) error {
	_, err := model.DetachFrom(ctx, playlist, "tracks", trackID)
	return err
}
