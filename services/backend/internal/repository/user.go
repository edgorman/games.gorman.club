package repository

import (
	"context"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
)

type UserRepository interface {
	Get(ctx context.Context, id string) (entity.User, error)
	// ByUsername matches whatever its case.
	ByUsername(ctx context.Context, username string) (entity.User, error)
	// Usernames returns the name of each account that exists, by id.
	Usernames(ctx context.Context, ids []string) (map[string]string, error)
	// Create returns the account as stored, which is the existing one if another request made it first.
	Create(ctx context.Context, user entity.User) (entity.User, error)
	Rename(ctx context.Context, id, username string) (entity.User, error)
	// Delete also frees the username. Deleting an account that is gone is not an error.
	Delete(ctx context.Context, id string) error
}
