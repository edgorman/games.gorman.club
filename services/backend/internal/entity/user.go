package entity

import (
	"regexp"
	"strings"
	"time"

	goaway "github.com/TwiN/go-away"
)

const (
	MinUsernameLength = 3
	MaxUsernameLength = 30
)

var usernamePattern = regexp.MustCompile(`^[A-Za-z0-9-]+$`)

// "me" would clash with /players/me and /users/me.
var reservedUsernames = map[string]bool{"me": true}

// Two words of the generated usernames happen to contain a blocked one.
var blockedWords = goaway.NewProfanityDetector().WithCustomDictionary(
	goaway.DefaultProfanities,
	append([]string{"sturdy", "wistful"}, goaway.DefaultFalsePositives...),
	goaway.DefaultFalseNegatives,
)

type User struct {
	// ID is Google's identifier for the account, and is never sent to a browser.
	ID        string
	Username  string
	CreatedAt time.Time
	UpdatedAt time.Time
}

func (u *User) SetUsername(username string) error {
	trimmed := strings.TrimSpace(username)
	switch {
	case trimmed == "":
		return ValidationError{Field: "username", Message: "is required"}
	case !usernamePattern.MatchString(trimmed):
		return ValidationError{Field: "username", Message: "must contain only letters, digits, and hyphens"}
	case reservedUsernames[strings.ToLower(trimmed)]:
		return ValidationError{Field: "username", Message: "is reserved"}
	case len(trimmed) < MinUsernameLength:
		return ValidationError{Field: "username", Message: minLengthMessage(MinUsernameLength)}
	case len(trimmed) > MaxUsernameLength:
		return ValidationError{Field: "username", Message: lengthMessage(MaxUsernameLength)}
	case hasBlockedWord(trimmed):
		return ValidationError{Field: "username", Message: "is not allowed"}
	}

	u.Username = trimmed
	return nil
}

// hasBlockedWord looks at each word by itself, because two harmless words can make
// a blocked one across a hyphen. Pieces of three letters or fewer are joined first, so spelling a word out doesn't hide it.
func hasBlockedWord(username string) bool {
	joined := ""
	for _, word := range strings.Split(username, usernameSeparator) {
		if len(word) <= 3 {
			joined += word
		} else {
			joined = ""
		}
		if blockedWords.IsProfane(word) || blockedWords.IsProfane(joined) {
			return true
		}
	}
	return false
}

// UsernameKey is what must be unique: the same name in another case is the same name.
func (u User) UsernameKey() string {
	return strings.ToLower(u.Username)
}

func (u User) Normalized() (User, error) {
	if u.ID == "" {
		return User{}, ValidationError{Field: "id", Message: "is required"}
	}
	if err := u.SetUsername(u.Username); err != nil {
		return User{}, err
	}
	return u, nil
}
