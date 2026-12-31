package repository

import (
	"context"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
)

type GroupRepository interface {
	Create(ctx context.Context, group entity.Group) error
	Get(ctx context.Context, id string) (entity.Group, error)
	ByCode(ctx context.Context, code string) (entity.Group, error)
	// Of returns the groups the player is in.
	Of(ctx context.Context, userID string) ([]entity.Group, error)
	// Blocking returns the groups that have blocked the player.
	Blocking(ctx context.Context, userID string) ([]entity.Group, error)
	// Update changes a group in one step. Nothing is saved if change fails.
	Update(ctx context.Context, id string, change func(*entity.Group) error) (entity.Group, error)
	// Delete erases the group with its code and its days. It is not an error if it is gone.
	Delete(ctx context.Context, id string) error

	// Note puts a member's entry on the group's day. An entry without a score never replaces one with.
	Note(ctx context.Context, groupID, date, userID, game string, entry entity.Entry) error
	// Days returns what the group has of those dates.
	Days(ctx context.Context, groupID string, dates []string) (map[string]entity.Day, error)
	// Forget erases a player from every day of the group.
	Forget(ctx context.Context, groupID, userID string) error
}
