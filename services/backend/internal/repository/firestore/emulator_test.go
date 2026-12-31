package firestore

import (
	"errors"
	"fmt"
	"os"
	"sync"
	"testing"
	"time"

	fs "cloud.google.com/go/firestore"

	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

// What the scenarios can't reach: features_test.go runs them against the emulator too.

func newClient(t *testing.T) *fs.Client {
	t.Helper()
	if os.Getenv("FIRESTORE_EMULATOR_HOST") == "" {
		t.Skip("FIRESTORE_EMULATOR_HOST is unset; see AGENTS.md to run these")
	}
	client, err := fs.NewClient(t.Context(), fmt.Sprintf("test-%d", time.Now().UnixNano()))
	if err != nil {
		t.Fatalf("firestore client: %v", err)
	}
	t.Cleanup(func() { client.Close() })
	return client
}

func TestEmulatorUser_TwoFirstSignInsMakeOneAccount(t *testing.T) {
	users := NewUserRepository(newClient(t))
	names := make([]string, 2)
	var wait sync.WaitGroup
	for i := range names {
		wait.Go(func() {
			user, err := users.Create(t.Context(), entity.User{ID: "ann", Username: fmt.Sprintf("name-%d", i)})
			if err != nil {
				t.Errorf("Create: %v", err)
			}
			names[i] = user.Username
		})
	}
	wait.Wait()
	if names[0] != names[1] {
		t.Errorf("the two sign-ins got %q, want the same account", names)
	}
}

func TestEmulatorUser_OnlyOneGetsAUsername(t *testing.T) {
	users := NewUserRepository(newClient(t))
	results := make([]error, 2)
	var wait sync.WaitGroup
	for i := range results {
		wait.Go(func() {
			_, results[i] = users.Create(t.Context(), entity.User{ID: fmt.Sprintf("player-%d", i), Username: "otter"})
		})
	}
	wait.Wait()
	if errors.Is(results[0], repository.ErrUsernameTaken) == errors.Is(results[1], repository.ErrUsernameTaken) {
		t.Errorf("results = %v, want exactly one ErrUsernameTaken", results)
	}
}

func TestEmulator_DeletedStaysDeleted(t *testing.T) {
	client := newClient(t)
	users, sessions := NewUserRepository(client), NewSessionRepository(client)

	if _, err := users.Rename(t.Context(), "ghost", "otter"); !errors.Is(err, repository.ErrNotFound) {
		t.Errorf("Rename = %v, want ErrNotFound", err)
	}
	if err := users.Delete(t.Context(), "ghost"); err != nil {
		t.Errorf("Delete = %v, want nil", err)
	}
	session, _ := entity.NewSession("ghost", time.Now())
	if err := sessions.Renew(t.Context(), session); !errors.Is(err, repository.ErrNotFound) {
		t.Errorf("Renew = %v, want ErrNotFound", err)
	}
}
