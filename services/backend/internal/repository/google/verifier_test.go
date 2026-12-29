package google

import (
	"context"
	"errors"
	"testing"

	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

func TestTokenVerifier_UnconfiguredClientID(t *testing.T) {
	id, err := NewTokenVerifier("").Verify(context.Background(), "any-token")

	if !errors.Is(err, repository.ErrAuthNotConfigured) {
		t.Fatalf("Verify = %v, want ErrAuthNotConfigured", err)
	}
	if id != "" {
		t.Errorf("id = %q, want none", id)
	}
}
