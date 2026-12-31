package service

import (
	"cmp"
	"context"
	"errors"
	"maps"
	"net/http"
	"slices"
	"strings"

	"github.com/edgorman/games.gorman.club/services/backend/internal/api"
	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

// writeGroupError answers for what can go wrong with a group.
func (s *Service) writeGroupError(w http.ResponseWriter, r *http.Request, err error) {
	var invalid entity.ValidationError
	switch {
	case errors.As(err, &invalid):
		writeError(w, http.StatusBadRequest, invalid.Error())
	case errors.Is(err, entity.ErrGroupFull), errors.Is(err, entity.ErrTooManyGroups), errors.Is(err, entity.ErrBlocked):
		writeError(w, http.StatusConflict, err.Error())
	case errors.Is(err, entity.ErrNewGroups), errors.Is(err, entity.ErrWrongCodes):
		writeError(w, http.StatusTooManyRequests, err.Error())
	case errors.Is(err, repository.ErrNotFound):
		writeError(w, http.StatusNotFound, "no such group")
	default:
		s.internalError(w, r, err)
	}
}

// membersGroup is the group, if the player is in it. Anyone else hears that there is none (GROUPS-1).
func (s *Service) membersGroup(r *http.Request, id string) (entity.Group, error) {
	if !entity.PossibleID(id) {
		return entity.Group{}, repository.ErrNotFound
	}
	group, err := s.groups.Get(r.Context(), id)
	if _, in := group.Members[userID(r)]; err == nil && !in {
		return entity.Group{}, repository.ErrNotFound
	}
	return group, err
}

func (s *Service) groupResponse(ctx context.Context, group entity.Group, me string) (api.Group, error) {
	out := api.Group{Id: group.ID, Name: group.Name, Code: group.Code, Owner: group.Owner == me, Blocked: []string{}}
	ids := slices.Collect(maps.Keys(group.Members))
	if out.Owner {
		ids = append(ids, group.Blocked...)
	}
	names, err := s.users.Usernames(ctx, ids)
	if err != nil {
		return out, err
	}
	for id := range group.Members {
		out.Members = append(out.Members, member{Username: names[id], Me: id == me, Owner: id == group.Owner})
	}
	slices.SortFunc(out.Members, func(a, b member) int { return cmp.Compare(strings.ToLower(a.Username), strings.ToLower(b.Username)) })
	if out.Owner {
		for _, id := range group.Blocked {
			if name, ok := names[id]; ok {
				out.Blocked = append(out.Blocked, name)
			}
		}
	}
	return out, nil
}

type member = struct {
	Me       bool   `json:"me"`
	Owner    bool   `json:"owner"`
	Username string `json:"username"`
}

func (s *Service) writeGroup(w http.ResponseWriter, r *http.Request, group entity.Group) {
	out, err := s.groupResponse(r.Context(), group, userID(r))
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	writeJSON(w, http.StatusOK, out)
}

func (s *Service) GetGroups(w http.ResponseWriter, r *http.Request) {
	groups, err := s.groups.Of(r.Context(), userID(r))
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	slices.SortFunc(groups, func(a, b entity.Group) int { return cmp.Or(cmp.Compare(a.Name, b.Name), cmp.Compare(a.ID, b.ID)) })
	out := api.Groups{Groups: []api.Group{}}
	for _, group := range groups {
		response, err := s.groupResponse(r.Context(), group, userID(r))
		if err != nil {
			s.internalError(w, r, err)
			return
		}
		out.Groups = append(out.Groups, response)
	}
	writeJSON(w, http.StatusOK, out)
}

// today checks the date a player says it is, which is when their results start to show (GROUPS-3).
func (s *Service) today(w http.ResponseWriter, date string) bool {
	if !entity.Open(date, s.now()) {
		writeError(w, http.StatusBadRequest, "date is not today")
		return false
	}
	return true
}

func (s *Service) roomForOneMore(ctx context.Context, userID string) error {
	groups, err := s.groups.Of(ctx, userID)
	if err == nil && len(groups) >= entity.MaxGroups {
		return entity.ErrTooManyGroups
	}
	return err
}

func (s *Service) CreateGroup(w http.ResponseWriter, r *http.Request) {
	var body api.NewGroup
	if !readJSON(w, r, &body) || !s.today(w, body.Date) {
		return
	}
	group, err := entity.NewGroup(body.Name, userID(r), body.Date)
	if err == nil {
		err = s.roomForOneMore(r.Context(), userID(r))
	}
	if err == nil {
		err = s.players.Guard(r.Context(), userID(r), func(g *entity.Guard) error { return g.Start(s.now()) })
	}
	if err == nil {
		err = s.groups.Create(r.Context(), group)
	}
	if err == nil {
		err = s.backfill(r.Context(), group.ID, userID(r), body.Date)
	}
	if err != nil {
		s.writeGroupError(w, r, err)
		return
	}
	s.writeGroup(w, r, group)
}

func (s *Service) JoinGroup(w http.ResponseWriter, r *http.Request) {
	var body api.JoinRequest
	if !readJSON(w, r, &body) || !s.today(w, body.Date) {
		return
	}
	group, err := s.join(r.Context(), userID(r), body)
	if err != nil {
		s.writeGroupError(w, r, err)
		return
	}
	s.writeGroup(w, r, group)
}

func (s *Service) join(ctx context.Context, userID string, body api.JoinRequest) (entity.Group, error) {
	now := s.now()
	if err := s.players.Guard(ctx, userID, func(g *entity.Guard) error { return g.MayTry(now) }); err != nil {
		return entity.Group{}, err
	}
	group, err := entity.Group{}, repository.ErrNotFound
	if code := entity.NormalCode(body.Code); code != "" {
		group, err = s.groups.ByCode(ctx, code)
	}
	if errors.Is(err, repository.ErrNotFound) {
		if err := s.players.Guard(ctx, userID, func(g *entity.Guard) error { g.Missed(now); return nil }); err != nil {
			return group, err
		}
		return group, repository.ErrNotFound
	}
	if err != nil {
		return group, err
	}
	if _, in := group.Members[userID]; in {
		return group, nil
	}
	if err := s.roomForOneMore(ctx, userID); err != nil {
		return group, err
	}
	group, err = s.groups.Update(ctx, group.ID, func(g *entity.Group) error { return g.Join(userID, body.Date) })
	if err != nil {
		return group, err
	}
	return group, s.backfill(ctx, group.ID, userID, body.Date)
}

var dailyGames = entity.Games()

// backfill puts on a new member's group what they had already done on the day they joined.
func (s *Service) backfill(ctx context.Context, groupID, userID, date string) error {
	found, err := s.players.Dailies(ctx, userID, dailyGames, []string{date})
	if err != nil {
		return err
	}
	for day, games := range found {
		for game, entry := range games {
			if err := s.groups.Note(ctx, groupID, day, userID, game, entry); err != nil {
				return err
			}
		}
	}
	return nil
}

// note puts an entry on every group the player is in.
func (s *Service) note(ctx context.Context, userID, game, date string, entry entity.Entry) error {
	groups, err := s.groups.Of(ctx, userID)
	if err != nil {
		return err
	}
	for _, group := range groups {
		// A group never holds what came before a member joined it (GROUPS-3).
		if date < group.Members[userID].Joined {
			continue
		}
		if err := s.groups.Note(ctx, group.ID, date, userID, game, entry); err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) PutStart(w http.ResponseWriter, r *http.Request, game, date string) {
	if !entity.HasDaily(game) || !entity.Open(date, s.now()) {
		writeError(w, http.StatusBadRequest, "no daily is open for that game and date")
		return
	}
	finished, err := s.players.Start(r.Context(), userID(r), game, date)
	if err == nil && !finished {
		err = s.note(r.Context(), userID(r), game, date, entity.Entry{})
	}
	if err != nil {
		s.internalError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// find is the account in the group, of those listed, with that username.
func (s *Service) find(ctx context.Context, ids []string, username string) (string, error) {
	names, err := s.users.Usernames(ctx, ids)
	if err != nil {
		return "", err
	}
	for id, name := range names {
		if strings.EqualFold(name, username) {
			return id, nil
		}
	}
	return "", repository.ErrNotFound
}

// takeOut removes a member and everything of theirs from the group.
func (s *Service) takeOut(ctx context.Context, groupID, userID string, block bool) error {
	_, err := s.groups.Update(ctx, groupID, func(g *entity.Group) error {
		g.Remove(userID, block)
		return nil
	})
	if err != nil {
		return err
	}
	return s.groups.Forget(ctx, groupID, userID)
}

func (s *Service) DeleteMember(w http.ResponseWriter, r *http.Request, id, username string) {
	ctx, me := r.Context(), userID(r)
	group, err := s.membersGroup(r, id)
	var target string
	if err == nil {
		target, err = s.find(ctx, slices.Collect(maps.Keys(group.Members)), username)
	}
	if err != nil {
		s.writeGroupError(w, r, err)
		return
	}
	switch {
	case target != me && group.Owner != me:
		writeError(w, http.StatusForbidden, "only the owner can remove someone")
		return
	case target == group.Owner:
		err = s.groups.Delete(ctx, id)
	default:
		err = s.takeOut(ctx, id, target, target != me)
	}
	if err != nil {
		s.writeGroupError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func (s *Service) DeleteBlocked(w http.ResponseWriter, r *http.Request, id, username string) {
	ctx := r.Context()
	group, err := s.membersGroup(r, id)
	if err == nil && group.Owner != userID(r) {
		writeError(w, http.StatusForbidden, "only the owner can unblock someone")
		return
	}
	var target string
	if err == nil {
		target, err = s.find(ctx, group.Blocked, username)
	}
	if err == nil {
		_, err = s.groups.Update(ctx, id, func(g *entity.Group) error {
			g.Unblock(target)
			return nil
		})
	}
	if err != nil {
		s.writeGroupError(w, r, err)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

// leaveEveryGroup closes the groups an account owns and takes it out of the rest, for its deletion.
func (s *Service) leaveEveryGroup(ctx context.Context, userID string) error {
	groups, err := s.groups.Of(ctx, userID)
	if err != nil {
		return err
	}
	for _, group := range groups {
		if group.Owner == userID {
			err = s.groups.Delete(ctx, group.ID)
		} else {
			err = s.takeOut(ctx, group.ID, userID, false)
		}
		if err != nil {
			return err
		}
	}
	blocking, err := s.groups.Blocking(ctx, userID)
	if err != nil {
		return err
	}
	for _, group := range blocking {
		_, err := s.groups.Update(ctx, group.ID, func(g *entity.Group) error {
			g.Unblock(userID)
			return nil
		})
		if err != nil {
			return err
		}
	}
	return nil
}

func (s *Service) GetBoard(w http.ResponseWriter, r *http.Request, id, game string, params api.GetBoardParams) {
	ctx, me, days := r.Context(), userID(r), int(params.Days)
	if !entity.HasDaily(game) || !entity.ValidDate(params.Date) || !slices.Contains([]int{1, 7, 30}, days) {
		writeError(w, http.StatusBadRequest, "no such board")
		return
	}
	group, err := s.membersGroup(r, id)
	var found map[string]entity.Day
	if err == nil {
		found, err = s.groups.Days(ctx, id, entity.Dates(params.Date, days))
	}
	var names map[string]string
	if err == nil {
		names, err = s.users.Usernames(ctx, slices.Collect(maps.Keys(group.Members)))
	}
	if err != nil {
		s.writeGroupError(w, r, err)
		return
	}
	var rows []entity.Row
	if days == 1 {
		rows = group.DayBoard(game, params.Date, found[params.Date])
	} else {
		rows = group.LongBoard(game, found)
	}
	board := api.Board{Rows: []api.BoardRow{}}
	for _, row := range rows {
		out := api.BoardRow{Username: names[row.UserID], Me: row.UserID == me}
		if row.Place > 0 {
			out.Place = &row.Place
		}
		switch {
		case days > 1:
			out.Won, out.Finished = &row.Won, &row.Finished
		case row.Score != nil:
			out.Result = scoreResponse(*row.Score)
		default:
			status := api.Unfinished
			if entity.Open(params.Date, s.now()) {
				status = api.Playing
			}
			out.Status = &status
		}
		board.Rows = append(board.Rows, out)
	}
	writeJSON(w, http.StatusOK, board)
}

func scoreResponse(s entity.Score) *api.Score {
	out := &api.Score{Points: s.Points, Lines: s.Lines, Guesses: s.Guesses, Time: s.Time, Help: s.Help, Of: s.Of}
	if s.Strokes != nil {
		out.Strokes = &s.Strokes
	}
	return out
}
