package entity

import (
	"crypto/rand"
	"errors"
	"slices"
	"strings"
	"time"
	"unicode/utf8"
)

// The limits of GROUPS-5, and of guessing a code (GROUPS-1).
const (
	MaxMembers      = 20
	MaxGroups       = 10
	MaxGroupsPerDay = 5
	maxWrongCodes   = 10
	wrongCodeWindow = time.Hour

	maxGroupName = 40
	codeLength   = 8
	// Without vowels a code can't spell a word, and without I, L and O nothing in it is mistaken.
	codeLetters = "BCDFGHJKMNPQRSTVWXZ"
)

var (
	ErrGroupFull     = errors.New("the group is full")
	ErrTooManyGroups = errors.New("you can be in 10 groups at most")
	ErrNewGroups     = errors.New("you can start 5 groups a day")
	ErrWrongCodes    = errors.New("too many wrong codes, try again later")
	ErrBlocked       = errors.New("the owner removed you from this group")
)

type Member struct {
	// Joined is the member's own date when they joined.
	Joined string
}

type Group struct {
	ID    string
	Name  string
	Code  string
	Owner string
	// Members and Blocked are by account id.
	Members map[string]Member
	Blocked []string
}

func random(alphabet string, length int) string {
	out := make([]byte, 0, length)
	b := make([]byte, 1)
	for len(out) < length {
		_, _ = rand.Read(b) // never fails
		// Bytes past the last whole run of the alphabet would favour its start.
		if int(b[0]) < 256-256%len(alphabet) {
			out = append(out, alphabet[int(b[0])%len(alphabet)])
		}
	}
	return string(out)
}

// NewGroup starts a group with its owner in it.
func NewGroup(name, owner, date string) (Group, error) {
	name = strings.Join(strings.Fields(name), " ")
	switch {
	case name == "":
		return Group{}, ValidationError{Field: "name", Message: "is required"}
	case utf8.RuneCountInString(name) > maxGroupName:
		return Group{}, ValidationError{Field: "name", Message: lengthMessage(maxGroupName)}
	case blockedWords.IsProfane(name):
		return Group{}, ValidationError{Field: "name", Message: "is not allowed"}
	}
	return Group{
		ID:      random(codeLetters, 2*codeLength),
		Name:    name,
		Code:    random(codeLetters, codeLength),
		Owner:   owner,
		Members: map[string]Member{owner: {Joined: date}},
	}, nil
}

// NormalCode is a code as typed, in the form it is stored. It is empty if nothing could have that code.
func NormalCode(typed string) string {
	code := strings.ToUpper(strings.TrimSpace(typed))
	if len(code) != codeLength || strings.Trim(code, codeLetters) != "" {
		return ""
	}
	return code
}

// Join adds a player. Joining again changes nothing.
func (g *Group) Join(userID, date string) error {
	switch _, in := g.Members[userID]; {
	case in:
		return nil
	case slices.Contains(g.Blocked, userID):
		return ErrBlocked
	case len(g.Members) >= MaxMembers:
		return ErrGroupFull
	}
	g.Members[userID] = Member{Joined: date}
	return nil
}

// Remove takes a member out, and blocks one the owner removed (GROUPS-4).
func (g *Group) Remove(userID string, block bool) {
	delete(g.Members, userID)
	if block && !slices.Contains(g.Blocked, userID) {
		g.Blocked = append(g.Blocked, userID)
	}
}

func (g *Group) Unblock(userID string) {
	g.Blocked = slices.DeleteFunc(g.Blocked, func(id string) bool { return id == userID })
}

// Guard is what a player's limits are counted from.
type Guard struct {
	Day        string
	NewGroups  int
	WrongSince time.Time
	Wrong      int
}

// Start counts a new group against the day's allowance.
func (g *Guard) Start(now time.Time) error {
	if day := now.Format(dateLayout); g.Day != day {
		g.Day, g.NewGroups = day, 0
	}
	if g.NewGroups >= MaxGroupsPerDay {
		return ErrNewGroups
	}
	g.NewGroups++
	return nil
}

// MayTry refuses a player who has lately typed too many wrong codes.
func (g Guard) MayTry(now time.Time) error {
	if g.Wrong >= maxWrongCodes && now.Sub(g.WrongSince) < wrongCodeWindow {
		return ErrWrongCodes
	}
	return nil
}

func (g *Guard) Missed(now time.Time) {
	if now.Sub(g.WrongSince) >= wrongCodeWindow {
		g.WrongSince, g.Wrong = now, 0
	}
	g.Wrong++
}

// PossibleID is whether a group could have the id, so that a store is only asked about one that could.
func PossibleID(id string) bool {
	return len(id) == 2*codeLength && strings.Trim(id, codeLetters) == ""
}
