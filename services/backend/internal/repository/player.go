package repository

import (
	"context"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
)

type PlayerRepository interface {
	// Get returns an empty player for an account that has saved nothing.
	Get(ctx context.Context, userID string) (entity.Player, error)
	// AddResult saves the result and counts it, unless its game and day already have one. It returns the
	// result that stands.
	AddResult(ctx context.Context, result entity.Result) (entity.Result, error)
	SetPublic(ctx context.Context, userID string, public bool) error
	SetFavourites(ctx context.Context, userID string, favourites []string) error
	// DeleteOwned erases the player's results and figures. It is not an error if there are none.
	DeleteOwned(ctx context.Context, userID string) error
}
