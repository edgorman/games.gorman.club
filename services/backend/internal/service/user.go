package service

import (
	"errors"
	"net/http"
	"time"

	"github.com/edgorman/games.gorman.club/services/backend/internal/api"
	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

func userResponse(user entity.User) api.CurrentUser {
	return api.CurrentUser{Username: user.Username}
}

func (s *Service) GetCurrentUser(w http.ResponseWriter, r *http.Request) {
	user, err := s.users.Get(r.Context(), userID(r))
	s.writeUser(w, r, user, err)
}

func (s *Service) PutCurrentUser(w http.ResponseWriter, r *http.Request) {
	var body api.UpdateCurrentUserRequest
	if !readJSON(w, r, &body) {
		return
	}
	user, err := s.users.Rename(r.Context(), userID(r), body.Username)
	s.writeUser(w, r, user, err)
}

func (s *Service) writeUser(w http.ResponseWriter, r *http.Request, user entity.User, err error) {
	var invalid entity.ValidationError
	switch {
	case err == nil:
		writeJSON(w, http.StatusOK, userResponse(user))
	case errors.As(err, &invalid):
		writeError(w, http.StatusBadRequest, invalid.Error())
	case errors.Is(err, repository.ErrUsernameTaken):
		writeError(w, http.StatusConflict, "username already taken")
	case errors.Is(err, repository.ErrNotFound):
		// The account was deleted while this session was being checked.
		writeSignedOut(w)
	default:
		s.internalError(w, r, err)
	}
}

// DeleteCurrentUser erases the account last, so that after a failure the player still has one to delete,
// if only by signing in again.
func (s *Service) DeleteCurrentUser(w http.ResponseWriter, r *http.Request) {
	if err := s.sessions.DeleteOwned(r.Context(), userID(r)); err != nil {
		s.internalError(w, r, err)
		return
	}
	if err := s.leaveEveryGroup(r.Context(), userID(r)); err != nil {
		s.internalError(w, r, err)
		return
	}
	if err := s.players.DeleteOwned(r.Context(), userID(r)); err != nil {
		s.internalError(w, r, err)
		return
	}
	if err := s.users.Delete(r.Context(), userID(r)); err != nil {
		s.internalError(w, r, err)
		return
	}
	http.SetCookie(w, s.sessionCookie("", -time.Second))
	w.WriteHeader(http.StatusNoContent)
}
