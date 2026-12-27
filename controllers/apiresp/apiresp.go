package apiresp

import (
	"errors"
	"net/http"

	"go.laravel.com/web"

	"app/entity"
	"app/models"
)

func OK(message string, data any) *web.Response {
	return web.JSON(entity.APIResponse{
		IsError: false,
		Message: message,
		Data:    data,
	})
}

func Created(message string, data any) *web.Response {
	return OK(message, data).WithStatus(http.StatusCreated)
}

func Error(status int, message string, data any) *web.Response {
	return web.JSON(entity.APIResponse{
		IsError: true,
		Message: message,
		Data:    data,
	}).WithStatus(status)
}

func RequireAPIAuth(r *web.Request, next web.Next) *web.Response {
	if models.CurrentUser(r) == nil {
		return Error(http.StatusUnauthorized, "Authentication required.", nil)
	}
	return next(r)
}

func FailServiceErr(err error) *web.Response {
	var valErr entity.ValidationError
	if errors.As(err, &valErr) {
		return web.Invalid(valErr.Field, valErr.Message)
	}
	return web.Fail(err)
}
