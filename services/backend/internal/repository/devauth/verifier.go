package devauth

import (
	"context"
	"errors"
	"strings"

	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

// Token signs in the account "dev", and "dev:<id>" any other.
const Token = "dev"

var _ repository.TokenVerifier = TokenVerifier{}

type TokenVerifier struct {
	Next repository.TokenVerifier
}

func (v TokenVerifier) Verify(ctx context.Context, idToken string) (string, error) {
	if idToken == Token {
		return Token, nil
	}
	if id, ok := strings.CutPrefix(idToken, Token+":"); ok && id != "" {
		return id, nil
	}
	if v.Next != nil {
		return v.Next.Verify(ctx, idToken)
	}
	return "", errors.New("not a development token")
}
