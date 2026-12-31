package repository

import (
	"context"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
)

type SessionRepository interface {
	Get(ctx context.Context, id string) (entity.Session, error)
	Create(ctx context.Context, session entity.Session) error
	// Renew saves a new expiry, and fails with ErrNotFound rather than bring back a deleted session.
	Renew(ctx context.Context, session entity.Session) error
	Delete(ctx context.Context, id string) error
	DeleteOwned(ctx context.Context, userID string) error
}
