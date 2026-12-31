package service

import (
	"context"
	"slices"
	"strings"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository/firestore"
)

type fakeUsers struct {
	players *fakePlayers
	users   map[string]entity.User
	// deleteErr fails the next Delete only.
	deleteErr error
	// taken makes that many creations find their username taken.
	taken int
}

func newFakeUsers() *fakeUsers {
	return &fakeUsers{users: map[string]entity.User{}, players: newFakePlayers()}
}

func (f *fakeUsers) Get(_ context.Context, id string) (entity.User, error) {
	user, ok := f.users[id]
	if !ok {
		return entity.User{}, repository.ErrNotFound
	}
	return user, nil
}

func (f *fakeUsers) ByUsername(_ context.Context, username string) (entity.User, error) {
	for _, user := range f.users {
		if user.UsernameKey() == strings.ToLower(username) {
			return user, nil
		}
	}
	return entity.User{}, repository.ErrNotFound
}

func (f *fakeUsers) Create(_ context.Context, user entity.User) (entity.User, error) {
	if f.taken > 0 {
		f.taken--
		return entity.User{}, repository.ErrUsernameTaken
	}
	return f.put(user)
}

func (f *fakeUsers) Rename(ctx context.Context, id, username string) (entity.User, error) {
	user, err := f.Get(ctx, id)
	if err != nil {
		return entity.User{}, err
	}
	user.Username = username
	return f.put(user)
}

func (f *fakeUsers) put(user entity.User) (entity.User, error) {
	user, err := user.Normalized()
	if err != nil {
		return entity.User{}, err
	}
	for id, other := range f.users {
		if id != user.ID && other.UsernameKey() == user.UsernameKey() {
			return entity.User{}, repository.ErrUsernameTaken
		}
	}
	f.users[user.ID] = user
	return user, nil
}

func (f *fakeUsers) Delete(_ context.Context, id string) error {
	if err := f.deleteErr; err != nil {
		f.deleteErr = nil
		return err
	}
	delete(f.users, id)
	return nil
}

type fakeSessions struct {
	sessions map[string]entity.Session
	renewals int
	err      error
	// deleteOwnedErr fails the next DeleteOwned only.
	deleteOwnedErr error
}

func newFakeSessions() *fakeSessions {
	return &fakeSessions{sessions: map[string]entity.Session{}}
}

func (f *fakeSessions) Get(_ context.Context, id string) (entity.Session, error) {
	if f.err != nil {
		return entity.Session{}, f.err
	}
	session, ok := f.sessions[id]
	if !ok {
		return entity.Session{}, repository.ErrNotFound
	}
	return session, nil
}

func (f *fakeSessions) Create(_ context.Context, session entity.Session) error {
	f.sessions[session.ID] = session
	return f.err
}

func (f *fakeSessions) Renew(_ context.Context, session entity.Session) error {
	if _, ok := f.sessions[session.ID]; !ok {
		return repository.ErrNotFound
	}
	f.renewals++
	f.sessions[session.ID] = session
	return f.err
}

func (f *fakeSessions) Delete(_ context.Context, id string) error {
	delete(f.sessions, id)
	return f.err
}

func (f *fakeSessions) DeleteOwned(_ context.Context, userID string) error {
	if err := f.deleteOwnedErr; err != nil {
		f.deleteOwnedErr = nil
		return err
	}
	for id, session := range f.sessions {
		if session.UserID == userID {
			delete(f.sessions, id)
		}
	}
	return f.err
}

type fakePlayers struct {
	players map[string]entity.Player
	results []entity.Result
	// err fails every call, and deleteOwnedErr the next DeleteOwned only.
	err            error
	deleteOwnedErr error
}

func newFakePlayers() *fakePlayers { return &fakePlayers{players: map[string]entity.Player{}} }

// playersOf is the store of figures that goes with a store of accounts.
func playersOf(users repository.UserRepository) repository.PlayerRepository {
	if fake, ok := users.(*fakeUsers); ok {
		return fake.players
	}
	return firestore.NewPlayerRepository(users.(*firestore.UserRepository).Client())
}

func (f *fakePlayers) holds(userID string) bool {
	_, held := f.players[userID]
	return held || slices.ContainsFunc(f.results, func(r entity.Result) bool { return r.UserID == userID })
}

func (f *fakePlayers) Get(_ context.Context, userID string) (entity.Player, error) {
	return f.players[userID], f.err
}

func (f *fakePlayers) AddResult(_ context.Context, result entity.Result) (entity.Result, error) {
	for _, saved := range f.results {
		if saved.UserID == result.UserID && saved.Game == result.Game && saved.Date == result.Date {
			return saved, f.err
		}
	}
	f.results = append(f.results, result)
	player := f.players[result.UserID]
	player.Add(result)
	f.players[result.UserID] = player
	return result, f.err
}

func (f *fakePlayers) SetPublic(_ context.Context, userID string, public bool) error {
	player := f.players[userID]
	player.Public = public
	f.players[userID] = player
	return f.err
}

func (f *fakePlayers) SetFavourites(_ context.Context, userID string, favourites []string) error {
	player := f.players[userID]
	player.Favourites = favourites
	f.players[userID] = player
	return f.err
}

func (f *fakePlayers) DeleteOwned(_ context.Context, userID string) error {
	if err := f.deleteOwnedErr; err != nil {
		f.deleteOwnedErr = nil
		return err
	}
	delete(f.players, userID)
	f.results = slices.DeleteFunc(f.results, func(r entity.Result) bool { return r.UserID == userID })
	return f.err
}
