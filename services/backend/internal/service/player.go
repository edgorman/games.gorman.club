package service

import (
	"errors"
	"maps"
	"net/http"
	"slices"

	"github.com/edgorman/games.gorman.club/services/backend/internal/api"
	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

func score(body api.Score) entity.Score {
	s := entity.Score{Points: body.Points, Lines: body.Lines, Guesses: body.Guesses, Time: body.Time, Help: body.Help, Of: body.Of}
	if body.Strokes != nil {
		s.Strokes = *body.Strokes
	}
	return s
}

func resultResponse(r entity.Result) api.Result {
	s := r.Score
	response := api.Result{Date: r.Date, Points: s.Points, Lines: s.Lines, Guesses: s.Guesses, Time: s.Time, Help: s.Help, Of: s.Of}
	if s.Strokes != nil {
		response.Strokes = &s.Strokes
	}
	return response
}

func pageResponse(user entity.User, player entity.Player) api.PlayerPage {
	page := api.PlayerPage{Username: user.Username, Public: player.Public, Favourites: []string{}, Games: []api.GameStats{}}
	if player.Favourites != nil {
		page.Favourites = player.Favourites
	}
	for _, game := range slices.Sorted(maps.Keys(player.Games)) {
		stats := player.Games[game]
		out := api.GameStats{Game: game, Played: stats.Played, Streak: stats.Streak, StreakEnd: stats.StreakEnd, Last: resultResponse(stats.Last)}
		if stats.Best != nil {
			best := resultResponse(*stats.Best)
			out.Best = &best
		}
		if stats.Won > 0 {
			average := float32(stats.Total) / float32(stats.Won)
			out.Average = &average
		}
		page.Games = append(page.Games, out)
	}
	return page
}

func (s *Service) PutResult(w http.ResponseWriter, r *http.Request, game, date string) {
	var body api.Score
	if !readJSON(w, r, &body) {
		return
	}
	result := entity.Result{UserID: userID(r), Game: game, Date: date, Score: score(body)}
	var invalid entity.ValidationError
	if err := result.Validate(s.now()); errors.As(err, &invalid) {
		writeError(w, http.StatusBadRequest, invalid.Error())
		return
	}
	saved, err := s.players.AddResult(r.Context(), result)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	// Done for the first result that stands, so sending it again repairs a failure here.
	if err := s.note(r.Context(), saved.UserID, saved.Game, saved.Date, entity.Entry{Score: &saved.Score}); err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, resultResponse(saved))
}

func (s *Service) GetCurrentPage(w http.ResponseWriter, r *http.Request) {
	user, err := s.users.Get(r.Context(), userID(r))
	if errors.Is(err, repository.ErrNotFound) {
		writeSignedOut(w)
		return
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	player, err := s.players.Get(r.Context(), user.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, pageResponse(user, player))
}

func (s *Service) PutCurrentPage(w http.ResponseWriter, r *http.Request) {
	var body api.PageSettings
	if !readJSON(w, r, &body) {
		return
	}
	if err := s.players.SetPublic(r.Context(), userID(r), body.Public); err != nil {
		s.internalError(w, r, err)
		return
	}
	s.GetCurrentPage(w, r)
}

func (s *Service) PutCurrentFavourites(w http.ResponseWriter, r *http.Request) {
	var body api.Favourites
	if !readJSON(w, r, &body) {
		return
	}
	var invalid entity.ValidationError
	if err := entity.CheckFavourites(body.Favourites); errors.As(err, &invalid) {
		writeError(w, http.StatusBadRequest, invalid.Error())
		return
	}
	if err := s.players.SetFavourites(r.Context(), userID(r), body.Favourites); err != nil {
		s.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// GetPlayer answers the same for a hidden page as for a username nobody has (PLAYERS-1).
func (s *Service) GetPlayer(w http.ResponseWriter, r *http.Request, username string) {
	const missing = "no such player"
	if !entity.PossibleUsername(username) {
		writeError(w, http.StatusNotFound, missing)
		return
	}
	user, err := s.users.ByUsername(r.Context(), username)
	if errors.Is(err, repository.ErrNotFound) {
		writeError(w, http.StatusNotFound, missing)
		return
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	player, err := s.players.Get(r.Context(), user.ID)
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	if !player.Public {
		writeError(w, http.StatusNotFound, missing)
		return
	}
	writeJSON(w, http.StatusOK, pageResponse(user, player))
}
