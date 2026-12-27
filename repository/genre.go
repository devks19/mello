package repository

import (
	"context"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type GenreRepository struct{}

func NewGenreRepository() *GenreRepository {
	return &GenreRepository{}
}

func (r *GenreRepository) ListOrdered(ctx context.Context) ([]models.Genre, error) {
	return model.Query[models.Genre]().OrderBy("name").Get(ctx)
}

func (r *GenreRepository) Count(ctx context.Context) (int, error) {
	return model.Query[models.Genre]().Count(ctx)
}

func (r *GenreRepository) ExistsBySlug(ctx context.Context, slug string) (bool, error) {
	return model.Query[models.Genre]().WhereEq("slug", slug).Exists(ctx)
}

func (r *GenreRepository) ExistsBySlugExcludingID(ctx context.Context, slug string, id int64) (bool, error) {
	return model.Query[models.Genre]().WhereEq("slug", slug).Where("id", "!=", id).Exists(ctx)
}

func (r *GenreRepository) Create(ctx context.Context, genre *models.Genre) error {
	return model.Create(ctx, genre)
}

func (r *GenreRepository) UpdateAndRenameTracks(ctx context.Context, genre *models.Genre, name, slug, description string) error {
	oldName := genre.Name
	return db.Transaction(ctx, func(tx context.Context) error {
		if err := model.Update(tx, genre, db.Values{
			"name":        name,
			"slug":        slug,
			"description": description,
		}); err != nil {
			return err
		}

		if oldName != name {
			if _, err := model.Query[models.Track]().
				WhereEq("genre", oldName).
				Update(tx, db.Values{"genre": name}); err != nil {
				return err
			}
		}
		return nil
	})
}

func (r *GenreRepository) Delete(ctx context.Context, genre *models.Genre) error {
	return model.Delete(ctx, genre)
}
