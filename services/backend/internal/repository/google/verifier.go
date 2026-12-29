package google

import (
	"context"
	"fmt"
	"slices"

	"google.golang.org/api/idtoken"

	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

var issuers = []string{"accounts.google.com", "https://accounts.google.com"}

var _ repository.TokenVerifier = (*TokenVerifier)(nil)

type TokenVerifier struct {
	clientID string
}

func NewTokenVerifier(clientID string) *TokenVerifier {
	return &TokenVerifier{clientID: clientID}
}

func (v *TokenVerifier) Verify(ctx context.Context, idToken string) (string, error) {
	if v.clientID == "" {
		return "", repository.ErrAuthNotConfigured
	}

	payload, err := idtoken.Validate(ctx, idToken, v.clientID)
	if err != nil {
		return "", err
	}
	if !slices.Contains(issuers, payload.Issuer) {
		return "", fmt.Errorf("unexpected issuer %q", payload.Issuer)
	}

	return payload.Subject, nil
}
