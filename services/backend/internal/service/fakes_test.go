package service

import (
	"context"
	"maps"
	"slices"
	"strings"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository/firestore"
)

type fakeUsers struct {
	players *fakePlayers
	groups  *fakeGroups
	users   map[string]entity.User
	// deleteErr fails the next Delete only.
	deleteErr error
	// taken makes that many creations find their username taken.
	taken int
}

func newFakeUsers() *fakeUsers {
	return &fakeUsers{users: map[string]entity.User{}, players: newFakePlayers(), groups: newFakeGroups()}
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
	starts  map[[3]string]bool
	// err fails every call, and deleteOwnedErr the next DeleteOwned only.
	err            error
	deleteOwnedErr error
}

func newFakePlayers() *fakePlayers {
	return &fakePlayers{players: map[string]entity.Player{}, starts: map[[3]string]bool{}}
}

// playersOf is the store of figures that goes with a store of accounts.
func playersOf(users repository.UserRepository) repository.PlayerRepository {
	if fake, ok := users.(*fakeUsers); ok {
		return fake.players
	}
	return firestore.NewPlayerRepository(users.(*firestore.UserRepository).Client())
}

func (f *fakePlayers) holds(userID string) bool {
	_, held := f.players[userID]
	return held || f.started(userID) || slices.ContainsFunc(f.results, func(r entity.Result) bool { return r.UserID == userID })
}

func (f *fakePlayers) started(userID string) bool {
	for key := range f.starts {
		if key[0] == userID {
			return true
		}
	}
	return false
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
	maps.DeleteFunc(f.starts, func(key [3]string, _ bool) bool { return key[0] == userID })
	f.results = slices.DeleteFunc(f.results, func(r entity.Result) bool { return r.UserID == userID })
	return f.err
}

func (f *fakeUsers) Usernames(_ context.Context, ids []string) (map[string]string, error) {
	names := map[string]string{}
	for _, id := range ids {
		if user, ok := f.users[id]; ok {
			names[id] = user.Username
		}
	}
	return names, nil
}

func (f *fakePlayers) Start(_ context.Context, userID, game, date string) (bool, error) {
	for _, saved := range f.results {
		if saved.UserID == userID && saved.Game == game && saved.Date == date {
			return true, f.err
		}
	}
	f.starts[[3]string{userID, game, date}] = true
	return false, f.err
}

func (f *fakePlayers) Dailies(_ context.Context, userID string, games, dates []string) (map[string]map[string]entity.Entry, error) {
	found := map[string]map[string]entity.Entry{}
	put := func(date, game string, entry entity.Entry) {
		if found[date] == nil {
			found[date] = map[string]entity.Entry{}
		}
		found[date][game] = entry
	}
	for _, date := range dates {
		for _, game := range games {
			if f.starts[[3]string{userID, game, date}] {
				put(date, game, entity.Entry{})
			}
		}
	}
	for _, result := range f.results {
		if result.UserID == userID && slices.Contains(games, result.Game) && slices.Contains(dates, result.Date) {
			put(result.Date, result.Game, entity.Entry{Score: &result.Score})
		}
	}
	return found, f.err
}

func (f *fakePlayers) Guard(_ context.Context, userID string, change func(*entity.Guard) error) error {
	player := f.players[userID]
	if err := change(&player.Guard); err != nil {
		return err
	}
	f.players[userID] = player
	return f.err
}

type fakeGroups struct {
	groups map[string]entity.Group
	days   map[string]map[string]entity.Day // by group, then date
}

func newFakeGroups() *fakeGroups {
	return &fakeGroups{groups: map[string]entity.Group{}, days: map[string]map[string]entity.Day{}}
}

// groupsOf is the store of groups that goes with a store of accounts.
func groupsOf(users repository.UserRepository) repository.GroupRepository {
	if fake, ok := users.(*fakeUsers); ok {
		return fake.groups
	}
	return firestore.NewGroupRepository(users.(*firestore.UserRepository).Client())
}

func (f *fakeGroups) holds(userID string) bool {
	for _, group := range f.groups {
		if _, in := group.Members[userID]; in || group.Owner == userID || slices.Contains(group.Blocked, userID) {
			return true
		}
	}
	for _, days := range f.days {
		for _, day := range days {
			if _, held := day[userID]; held {
				return true
			}
		}
	}
	return false
}

// copied stops a caller changing what is stored.
func copied(group entity.Group) entity.Group {
	group.Members = maps.Clone(group.Members)
	group.Blocked = slices.Clone(group.Blocked)
	return group
}

func (f *fakeGroups) Create(_ context.Context, group entity.Group) error {
	f.groups[group.ID] = copied(group)
	return nil
}

func (f *fakeGroups) Get(_ context.Context, id string) (entity.Group, error) {
	group, ok := f.groups[id]
	if !ok {
		return entity.Group{}, repository.ErrNotFound
	}
	return copied(group), nil
}

func (f *fakeGroups) ByCode(_ context.Context, code string) (entity.Group, error) {
	for _, group := range f.groups {
		if group.Code == code {
			return copied(group), nil
		}
	}
	return entity.Group{}, repository.ErrNotFound
}

func (f *fakeGroups) find(match func(entity.Group) bool) []entity.Group {
	found := []entity.Group{}
	for _, group := range f.groups {
		if match(group) {
			found = append(found, copied(group))
		}
	}
	return found
}

func (f *fakeGroups) Of(_ context.Context, userID string) ([]entity.Group, error) {
	return f.find(func(g entity.Group) bool { _, in := g.Members[userID]; return in }), nil
}

func (f *fakeGroups) Blocking(_ context.Context, userID string) ([]entity.Group, error) {
	return f.find(func(g entity.Group) bool { return slices.Contains(g.Blocked, userID) }), nil
}

func (f *fakeGroups) Update(ctx context.Context, id string, change func(*entity.Group) error) (entity.Group, error) {
	group, err := f.Get(ctx, id)
	if err == nil {
		err = change(&group)
	}
	if err != nil {
		return entity.Group{}, err
	}
	f.groups[id] = copied(group)
	return group, nil
}

func (f *fakeGroups) Delete(_ context.Context, id string) error {
	delete(f.groups, id)
	delete(f.days, id)
	return nil
}

func (f *fakeGroups) Note(_ context.Context, groupID, date, userID, game string, entry entity.Entry) error {
	if f.days[groupID] == nil {
		f.days[groupID] = map[string]entity.Day{}
	}
	if f.days[groupID][date] == nil {
		f.days[groupID][date] = entity.Day{}
	}
	day := f.days[groupID][date]
	if day[userID] == nil {
		day[userID] = map[string]entity.Entry{}
	}
	if entry.Score != nil || day[userID][game].Score == nil {
		day[userID][game] = entry
	}
	return nil
}

func (f *fakeGroups) Days(_ context.Context, groupID string, dates []string) (map[string]entity.Day, error) {
	found := map[string]entity.Day{}
	for _, date := range dates {
		if day, ok := f.days[groupID][date]; ok {
			found[date] = day
		}
	}
	return found, nil
}

func (f *fakeGroups) Forget(_ context.Context, groupID, userID string) error {
	for _, day := range f.days[groupID] {
		delete(day, userID)
	}
	return nil
}
