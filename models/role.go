package models

import (
	"time"

	"go.laravel.com/model"
)

type Permission struct {
	model.Model

	ID          int64     `json:"id"`
	Key         string    `json:"key"`
	Name        string    `json:"name"`
	Module      string    `json:"module"`
	Description string    `json:"description"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

type Role struct {
	model.Model

	ID          int64     `json:"id"`
	Name        string    `json:"name"`
	Slug        string    `json:"slug"`
	Description string    `json:"description"`
	IsSystem    bool      `json:"is_system"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`

	Permissions []Permission `json:"permissions,omitzero" model:"belongs_to_many,table=role_permission"`
	Users       []User       `json:"users,omitzero" model:"has_many"`
	UsersCount  *int         `json:"users_count,omitzero" model:"count"`
}
