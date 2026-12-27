package factories

import (
	"uuid"

	"go.laravel.com/factory"

	"app/models"
)

var Playlist = factory.New(func(fake *factory.Faker) models.Playlist {
	desc := fake.Sentence()
	return models.Playlist{
		UUID:        uuid.NewV7(),
		Name:        fake.Words(2),
		Description: &desc,
	}
})
