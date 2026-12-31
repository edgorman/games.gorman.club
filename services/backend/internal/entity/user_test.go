package entity

import (
	"strings"
	"testing"
)

// A drawn username that the filter refused would fail a player's first sign-in.
func TestGeneratedUsernamesPassTheFilter(t *testing.T) {
	check := func(first, second []string) {
		for _, a := range first {
			for _, b := range second {
				if name := a + usernameSeparator + b; hasBlockedWord(name) {
					t.Errorf("%q is refused", name)
				}
			}
		}
	}
	check(usernameAdjectives, usernameActions)
	check(usernameActions, usernameAnimals)
}

func TestHasBlockedWord_SpelledOut(t *testing.T) {
	for _, name := range []string{"s-h-i-t", "sh-it", "otter-s-h-1-t", "f-ucking", "fuc-ker"} {
		if !hasBlockedWord(name) {
			t.Errorf("%q is accepted", name)
		}
	}
}

func TestSetUsername_TrimsAndLimitsLength(t *testing.T) {
	var user User
	if err := user.SetUsername("  otter "); err != nil || user.Username != "otter" {
		t.Errorf("SetUsername = %q, %v", user.Username, err)
	}
	if err := user.SetUsername(strings.Repeat("a", MaxUsernameLength+1)); err == nil {
		t.Error("a name over the limit was accepted")
	}
	if user.Username != "otter" {
		t.Errorf("a refused name replaced the old one with %q", user.Username)
	}
}
