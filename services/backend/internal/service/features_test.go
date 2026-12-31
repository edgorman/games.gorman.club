package service

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
	"regexp"
	"strings"
	"testing"
	"time"

	fs "cloud.google.com/go/firestore"
	"github.com/cucumber/godog"

	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository/devauth"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository/firestore"
)

type stores struct {
	users    repository.UserRepository
	sessions repository.SessionRepository
	// holds says whether anything of an account's is stored.
	holds func(ctx context.Context, userID string) (bool, error)
}

// The scenarios run twice, because a rule the Firestore adapters enforce, such as a unique username,
// has its own copy in the fakes.

func TestFeatures(t *testing.T) {
	runFeatures(t, func() stores {
		users, sessions := newFakeUsers(), newFakeSessions()
		return stores{users, sessions, func(_ context.Context, userID string) (bool, error) {
			_, isUser := users.users[userID]
			for _, session := range sessions.sessions {
				isUser = isUser || session.UserID == userID
			}
			isUser = isUser || users.players.holds(userID)
			isUser = isUser || users.groups.holds(userID)
			return isUser, nil
		}}
	})
}

func TestEmulatorFeatures(t *testing.T) {
	if os.Getenv("FIRESTORE_EMULATOR_HOST") == "" {
		t.Skip("FIRESTORE_EMULATOR_HOST is unset; see AGENTS.md to run these")
	}
	runFeatures(t, func() stores {
		client, err := fs.NewClient(t.Context(), fmt.Sprintf("features-%d", time.Now().UnixNano()))
		if err != nil {
			t.Fatalf("firestore client: %v", err)
		}
		t.Cleanup(func() { client.Close() })
		return stores{firestore.NewUserRepository(client), firestore.NewSessionRepository(client), func(ctx context.Context, userID string) (bool, error) {
			// Every collection, so one added later can't be forgotten.
			collections, err := client.Collections(ctx).GetAll()
			if err != nil {
				return false, err
			}
			for _, collection := range collections {
				docs, err := collection.Documents(ctx).GetAll()
				if err != nil {
					return false, err
				}
				for _, doc := range docs {
					if doc.Ref.ID == userID || strings.Contains(fmt.Sprint(doc.Data()), userID) {
						return true, nil
					}
				}
			}
			return false, nil
		}}
	})
}

func runFeatures(t *testing.T, newStores func() stores) {
	// Run reports a feature file it can't find or parse only in its status, not to t.
	status := godog.TestSuite{
		ScenarioInitializer: func(sc *godog.ScenarioContext) { defineSteps(sc, newStores()) },
		Options: &godog.Options{
			Format: "progress", Strict: true, TestingT: t,
			Paths: []string{"../../features"},
		},
	}.Run()
	if status != 0 {
		t.Fatalf("godog exited with status %d", status)
	}
}

var threeWords = regexp.MustCompile(`^[a-z]+-[a-z]+-[a-z]+$`)

func defineSteps(sc *godog.ScenarioContext, stores stores) {
	now := time.Now()
	handler := New(
		Config{Logger: slog.New(slog.DiscardHandler), Now: func() time.Time { return now }},
		stores.users, stores.sessions, devauth.TokenVerifier{},
		playersOf(stores.users),
		groupsOf(stores.users),
	).Handler()

	cookies := map[string]*http.Cookie{} // by player and device
	latest := map[string]string{}        // the device each player last signed in on
	var answer *httptest.ResponseRecorder

	send := func(player, device, method, path string, body any) *httptest.ResponseRecorder {
		encoded, _ := json.Marshal(body)
		req := httptest.NewRequest(method, path, strings.NewReader(string(encoded)))
		req.Header.Set("Content-Type", "application/json")
		if cookie := cookies[player+device]; cookie != nil {
			req.AddCookie(cookie)
		}
		rec := httptest.NewRecorder()
		handler.ServeHTTP(rec, req)
		return rec
	}
	signIn := func(player, device string) error {
		answer = send(player, "", http.MethodPost, "/session", map[string]string{"idToken": devauth.Token + ":" + player})
		if answer.Code != http.StatusOK {
			return fmt.Errorf("signing in answered %d %s", answer.Code, answer.Body)
		}
		cookies[player+device] = answer.Result().Cookies()[0]
		latest[player] = device
		return nil
	}
	rename := func(player, username string) {
		answer = send(player, latest[player], http.MethodPut, "/users/me", map[string]string{"username": username})
	}
	username := func(player string) (string, error) {
		rec := send(player, latest[player], http.MethodGet, "/users/me", nil)
		var body struct{ Username, Error string }
		if err := json.Unmarshal(rec.Body.Bytes(), &body); err != nil {
			return "", err
		}
		if rec.Code != http.StatusOK {
			return "", fmt.Errorf("got %d %s", rec.Code, body.Error)
		}
		return body.Username, nil
	}

	sc.Step(`^(\w+) signs in on a (\w+)$`, signIn)
	defineResultSteps(sc, &now, &answer, send, signIn, latest)
	defineGroupSteps(sc, &answer, send, signIn, latest)
	sc.Step(`^(\w+) has the username "([^"]*)"$`, func(player, name string) error {
		if err := signIn(player, "phone"); err != nil {
			return err
		}
		if rename(player, name); answer.Code != http.StatusOK {
			return fmt.Errorf("got %d %s", answer.Code, answer.Body)
		}
		return nil
	})
	sc.Step(`^(\w+) asks for the username "([^"]*)"$`, rename)
	sc.Step(`^(\w+) deletes the account$`, func(player string) error {
		if answer = send(player, latest[player], http.MethodDelete, "/users/me", nil); answer.Code != http.StatusNoContent {
			return fmt.Errorf("got %d %s", answer.Code, answer.Body)
		}
		return nil
	})
	sc.Step(`^(\w+) signs out on the (\w+)$`, func(player, device string) error {
		if answer = send(player, device, http.MethodDelete, "/session", nil); answer.Code != http.StatusNoContent {
			return fmt.Errorf("got %d %s", answer.Code, answer.Body)
		}
		return nil
	})
	sc.Step(`^(\w+) visits on the (\w+)$`, func(player, device string) { send(player, device, http.MethodGet, "/users/me", nil) })
	sc.Step(`^(\d+) days pass$`, func(days int) { now = now.Add(time.Duration(days) * 24 * time.Hour) })

	sc.Step(`^(\w+) is signed (in|out) on the (\w+)$`, func(player, state, device string) error {
		want := map[string]int{"in": http.StatusOK, "out": http.StatusUnauthorized}[state]
		if rec := send(player, device, http.MethodGet, "/users/me", nil); rec.Code != want {
			return fmt.Errorf("got %d %s, want %d", rec.Code, rec.Body, want)
		}
		return nil
	})
	sc.Step(`^(\w+)'s username is "([^"]*)"$`, func(player, want string) error {
		if got, err := username(player); err != nil || got != want {
			return fmt.Errorf("got %q, %v", got, err)
		}
		return nil
	})
	sc.Step(`^(\w+)'s username is three random words$`, func(player string) error {
		if got, err := username(player); err != nil || !threeWords.MatchString(got) {
			return fmt.Errorf("got %q, %v", got, err)
		}
		return nil
	})
	sc.Step(`^the answer is "([^"]*)"$`, func(want string) error {
		var body struct{ Error string }
		if err := json.Unmarshal(answer.Body.Bytes(), &body); err != nil {
			return err
		}
		if (want == "ok") != (answer.Code == http.StatusOK) || want != "ok" && body.Error != want {
			return fmt.Errorf("got %d %q", answer.Code, body.Error)
		}
		return nil
	})
	sc.Step(`^the answer holds only a username$`, func() error {
		var body map[string]any
		if err := json.Unmarshal(answer.Body.Bytes(), &body); err != nil {
			return err
		}
		if len(body) != 1 || body["username"] == nil {
			return fmt.Errorf("got %s", answer.Body)
		}
		return nil
	})
	sc.Step(`^nothing of (\w+)'s is stored$`, func(ctx context.Context, player string) error {
		if held, err := stores.holds(ctx, player); err != nil || held {
			return fmt.Errorf("stored: %v, %v", held, err)
		}
		return nil
	})
}
