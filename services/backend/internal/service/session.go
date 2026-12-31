package service

import (
	"context"
	"errors"
	"fmt"
	"mime"
	"net/http"
	"time"

	"github.com/edgorman/games.gorman.club/services/backend/internal/api"
	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

const usernameAttempts = 5

func (s *Service) CreateSession(w http.ResponseWriter, r *http.Request) {
	// SameSite can't stop another site's form from setting a cookie, but a form can't send JSON.
	if mediaType, _, _ := mime.ParseMediaType(r.Header.Get("Content-Type")); mediaType != "application/json" {
		writeError(w, http.StatusUnsupportedMediaType, "Content-Type must be application/json")
		return
	}
	var body api.SessionRequest
	if !readJSON(w, r, &body) {
		return
	}

	id, err := s.verifier.Verify(r.Context(), body.IdToken)
	if errors.Is(err, repository.ErrAuthNotConfigured) {
		s.internalError(w, r, err)
		return
	}
	if err != nil {
		// Also how a wrong client id, or Google being out of reach, shows itself.
		s.cfg.Logger.Warn("sign-in refused", "error", err)
		writeError(w, http.StatusUnauthorized, "invalid token")
		return
	}

	user, err := s.findOrCreateUser(r.Context(), id)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	session, key := entity.NewSession(user.ID, s.now())
	if err := s.sessions.Create(r.Context(), session); err != nil {
		s.internalError(w, r, err)
		return
	}

	http.SetCookie(w, s.sessionCookie(key, entity.SessionLifetime))
	writeJSON(w, http.StatusOK, userResponse(user))
}

func (s *Service) findOrCreateUser(ctx context.Context, id string) (entity.User, error) {
	user, err := s.users.Get(ctx, id)
	if !errors.Is(err, repository.ErrNotFound) {
		return user, err
	}
	for range usernameAttempts {
		user, err = s.users.Create(ctx, entity.User{ID: id, Username: entity.NewUsername()})
		if !errors.Is(err, repository.ErrUsernameTaken) {
			return user, err
		}
	}
	return entity.User{}, fmt.Errorf("no free username after %d attempts: %w", usernameAttempts, err)
}

func (s *Service) DeleteSession(w http.ResponseWriter, r *http.Request) {
	if id := sessionID(r); id != "" {
		if err := s.sessions.Delete(r.Context(), id); err != nil {
			s.internalError(w, r, err)
			return
		}
	}
	http.SetCookie(w, s.sessionCookie("", -time.Second))
	w.WriteHeader(http.StatusNoContent)
}

func (s *Service) sessionCookie(value string, lifetime time.Duration) *http.Cookie {
	return &http.Cookie{
		Name:     sessionCookie,
		Value:    value,
		Path:     "/",
		MaxAge:   int(lifetime.Seconds()),
		HttpOnly: true,
		// SameSite=Strict keeps the cookie off every cross-site request, which is the CSRF defence.
		SameSite: http.SameSiteStrictMode,
		// Local development is plain http.
		Secure: s.cfg.Environment != "local",
	}
}
