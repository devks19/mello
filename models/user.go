package models

import (
	"context"
	"strconv"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/model"
)

type User struct {
	model.Model

	ID               int64             `json:"id"`
	Name             string            `json:"name"`
	Email            string            `json:"email"`
	RoleID           *int64            `json:"role_id"`
	OnboardingGenres db.JSON[[]string] `json:"onboarding_genres" db:",default"`
	EmailVerifiedAt  *time.Time        `json:"email_verified_at"`
	Password         string            `json:"-"`
	RememberToken    *string           `json:"-"`
	CreatedAt        time.Time         `json:"created_at"`
	UpdatedAt        time.Time         `json:"updated_at"`

	Role *Role `json:"role,omitzero" model:"belongs_to"`
}

var _ auth.Authenticatable = User{}

func (u User) AuthIdentifier() string {
	return strconv.FormatInt(u.ID, 10)
}

func (u User) AuthPassword() string {
	return u.Password
}

func (u User) AuthRememberToken() string {
	if u.RememberToken == nil {
		return ""
	}

	return *u.RememberToken
}

func CurrentUser(ctx context.Context) *User {
	return auth.User[User](ctx)
}
