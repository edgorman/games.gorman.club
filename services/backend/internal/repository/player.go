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
	// Start notes that a daily was begun. finished is true if it already has a result.
	Start(ctx context.Context, userID, game, date string) (finished bool, err error)
	// Dailies returns what the player has of each game on those dates: the result, or nil if only begun.
	Dailies(ctx context.Context, userID string, games, dates []string) (map[string]map[string]entity.Entry, error)
	// Guard changes the player's limits in one step. Nothing is saved if change fails.
	Guard(ctx context.Context, userID string, change func(*entity.Guard) error) error
	// DeleteOwned erases the player's results, starts and figures. It is not an error if there are none.
	DeleteOwned(ctx context.Context, userID string) error
}
