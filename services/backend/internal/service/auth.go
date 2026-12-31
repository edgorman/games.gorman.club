package service

import (
	"context"
	"errors"
	"net/http"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

const sessionCookie = "session"

type contextKey struct{}

// sessionID is empty when the browser sent no session.
func sessionID(r *http.Request) string {
	cookie, err := r.Cookie(sessionCookie)
	if err != nil || cookie.Value == "" {
		return ""
	}
	return entity.SessionID(cookie.Value)
}

// requireSession lets through a signed-in visitor, whose visit keeps the session going (ACCOUNTS-4).
func (s *Service) requireSession(next http.Handler) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		id := sessionID(r)
		if id == "" {
			writeSignedOut(w)
			return
		}
		session, err := s.sessions.Get(r.Context(), id)
		if errors.Is(err, repository.ErrNotFound) || err == nil && session.Expired(s.now()) {
			writeSignedOut(w)
			return
		}
		if err != nil {
			s.internalError(w, r, err)
			return
		}

		if renewed, changed := session.Renewed(s.now()); changed {
			err := s.sessions.Renew(r.Context(), renewed)
			if errors.Is(err, repository.ErrNotFound) {
				writeSignedOut(w)
				return
			}
			if err != nil {
				s.internalError(w, r, err)
				return
			}
			if cookie, err := r.Cookie(sessionCookie); err == nil {
				http.SetCookie(w, s.sessionCookie(cookie.Value, entity.SessionLifetime))
			}
		}
		next.ServeHTTP(w, r.WithContext(context.WithValue(r.Context(), contextKey{}, session.UserID)))
	}
}

func userID(r *http.Request) string {
	id, _ := r.Context().Value(contextKey{}).(string)
	return id
}

func writeSignedOut(w http.ResponseWriter) {
	writeError(w, http.StatusUnauthorized, "not signed in")
}
