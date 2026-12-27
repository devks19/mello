package factories

import (
	"strings"

	"go.laravel.com/factory"

	"app/models"
)

var Role = factory.New(func(fake *factory.Faker) models.Role {
	name := fake.Unique().Word()
	return models.Role{
		Name:        strings.ToUpper(name[:1]) + name[1:],
		Slug:        strings.ToLower(name),
		Description: "Custom role created for tests",
		IsSystem:    false,
	}
})
