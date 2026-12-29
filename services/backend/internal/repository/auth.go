package repository

import "context"

type TokenVerifier interface {
	// Verify returns the account an ID token was issued to.
	Verify(ctx context.Context, idToken string) (userID string, err error)
}
