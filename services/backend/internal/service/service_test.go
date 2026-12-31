package service

import (
	"errors"
	"log/slog"
	"maps"
	"net/http"
	"net/http/httptest"
	"slices"
	"strings"
	"testing"
	"time"

	"github.com/edgorman/games.gorman.club/services/backend/internal/api"
	"github.com/edgorman/games.gorman.club/services/backend/internal/entity"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository/devauth"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository/google"
)

type fixture struct {
	t        *testing.T
	users    *fakeUsers
	sessions *fakeSessions
	now      time.Time
	verifier repository.TokenVerifier
	env      string
}

func newFixture(t *testing.T) *fixture {
	return &fixture{t: t, users: newFakeUsers(), sessions: newFakeSessions(), now: time.Now(), verifier: devauth.TokenVerifier{}, env: "stag"}
}

func (f *fixture) send(method, path, body, key string) *httptest.ResponseRecorder {
	f.t.Helper()
	req := httptest.NewRequest(method, path, strings.NewReader(body))
	req.Header.Set("Content-Type", "application/json")
	if key != "" {
		req.AddCookie(&http.Cookie{Name: sessionCookie, Value: key})
	}
	rec := httptest.NewRecorder()
	New(Config{Environment: f.env, Commit: "abc123", Logger: slog.New(slog.DiscardHandler), Now: func() time.Time { return f.now }},
		f.users, f.sessions, f.verifier, f.users.players, f.users.groups).Handler().ServeHTTP(rec, req)
	return rec
}

func (f *fixture) signIn() *http.Cookie {
	f.t.Helper()
	rec := f.send(http.MethodPost, "/session", `{"idToken":"dev:ann"}`, "")
	if rec.Code != http.StatusOK || len(rec.Result().Cookies()) != 1 {
		f.t.Fatalf("sign-in = %d %s", rec.Code, rec.Body)
	}
	return rec.Result().Cookies()[0]
}

func TestPublicRoutes(t *testing.T) {
	spec, err := api.GetSwagger()
	if err != nil {
		t.Fatal(err)
	}
	if err := spec.Validate(t.Context()); err != nil {
		t.Errorf("packages/api/openapi.yaml is not valid: %v", err)
	}
	public, err := publicRoutes()
	if err != nil {
		t.Fatal(err)
	}
	want := []string{"DELETE /session", "GET /health", "GET /players/{username}", "POST /session"}
	if got := slices.Sorted(maps.Keys(public)); !slices.Equal(got, want) {
		t.Errorf("routes open to anyone = %v, want %v", got, want)
	}
}

func TestSessionCookie(t *testing.T) {
	for env, secure := range map[string]bool{"stag": true, "local": false} {
		f := newFixture(t)
		f.env = env
		cookie := f.signIn()
		if !cookie.HttpOnly || cookie.SameSite != http.SameSiteStrictMode || cookie.Path != "/" || cookie.Domain != "" || cookie.MaxAge != 90*24*60*60 {
			t.Errorf("cookie = %+v", cookie)
		}
		if cookie.Secure != secure {
			t.Errorf("%s: Secure = %v, want %v", env, cookie.Secure, secure)
		}
		if _, ok := f.sessions.sessions[cookie.Value]; ok {
			t.Error("the store holds the cookie's own key, want only its hash")
		}
	}
}

func TestCreateSession_Refusals(t *testing.T) {
	f := newFixture(t)
	if got := f.send(http.MethodPost, "/session", `{"idToken":"forged"}`, "").Code; got != http.StatusUnauthorized {
		t.Errorf("forged token = %d, want 401", got)
	}
	if got := f.send(http.MethodPost, "/session", `nonsense`, "").Code; got != http.StatusBadRequest {
		t.Errorf("malformed body = %d, want 400", got)
	}

	form := httptest.NewRequest(http.MethodPost, "/session", strings.NewReader(`{"idToken":"dev"}`))
	form.Header.Set("Content-Type", "text/plain")
	rec := httptest.NewRecorder()
	New(Config{}, f.users, f.sessions, f.verifier, f.users.players, f.users.groups).Handler().ServeHTTP(rec, form)
	if rec.Code != http.StatusUnsupportedMediaType {
		t.Errorf("another site's form = %d, want 415", rec.Code)
	}

	f.verifier = google.NewTokenVerifier("")
	if got := f.send(http.MethodPost, "/session", `{"idToken":"dev"}`, "").Code; got != http.StatusInternalServerError {
		t.Errorf("no client id = %d, want 500", got)
	}
	if len(f.sessions.sessions) != 0 || len(f.users.users) != 0 {
		t.Error("a refused sign-in left something behind")
	}
}

func TestCreateSession_DrawsAnotherUsernameWhenTaken(t *testing.T) {
	f := newFixture(t)
	f.users.taken = usernameAttempts - 1
	f.signIn()

	f = newFixture(t)
	f.users.taken = usernameAttempts
	if got := f.send(http.MethodPost, "/session", `{"idToken":"dev:ann"}`, "").Code; got != http.StatusInternalServerError {
		t.Errorf("every draw taken = %d, want 500", got)
	}
}

func TestRequireSession(t *testing.T) {
	f := newFixture(t)
	key := f.signIn().Value

	for name, key := range map[string]string{"no cookie": "", "unknown key": "nonsense", "the stored hash": entity.SessionID(key)} {
		if got := f.send(http.MethodGet, "/users/me", "", key).Code; got != http.StatusUnauthorized {
			t.Errorf("%s = %d, want 401", name, got)
		}
	}

	rec := f.send(http.MethodGet, "/users/me", "", key)
	if rec.Code != http.StatusOK || len(rec.Result().Cookies()) != 0 || f.sessions.renewals != 0 {
		t.Errorf("a visit straight after = %d with cookies %v and %d renewals, want no renewal", rec.Code, rec.Result().Cookies(), f.sessions.renewals)
	}
	f.now = f.now.Add(2 * time.Hour)
	rec = f.send(http.MethodGet, "/users/me", "", key)
	if cookies := rec.Result().Cookies(); len(cookies) != 1 || cookies[0].Value != key || f.sessions.renewals != 1 {
		t.Errorf("a visit two hours later set %v with %d renewals, want the same key renewed once", cookies, f.sessions.renewals)
	}

	f.sessions.err = errors.New("firestore is down")
	if rec := f.send(http.MethodGet, "/users/me", "", key); rec.Code != http.StatusInternalServerError || strings.Contains(rec.Body.String(), "firestore") {
		t.Errorf("a failing store = %d %s, want 500 without the cause", rec.Code, rec.Body)
	}
}

func TestDeleteCurrentUser_CanBeRetried(t *testing.T) {
	f := newFixture(t)
	key := f.signIn().Value

	f.sessions.deleteOwnedErr = errors.New("firestore is down")
	if got := f.send(http.MethodDelete, "/users/me", "", key).Code; got != http.StatusInternalServerError || len(f.users.users) != 1 {
		t.Fatalf("sessions failing = %d with %d accounts, want 500 and the account kept", got, len(f.users.users))
	}

	f.users.deleteErr = errors.New("firestore is down")
	if got := f.send(http.MethodDelete, "/users/me", "", key).Code; got != http.StatusInternalServerError || len(f.sessions.sessions) != 0 {
		t.Fatalf("the account failing = %d with %d sessions, want 500 and none", got, len(f.sessions.sessions))
	}

	rec := f.send(http.MethodDelete, "/users/me", "", f.signIn().Value)
	if rec.Code != http.StatusNoContent || len(f.users.users) != 0 || len(f.sessions.sessions) != 0 {
		t.Errorf("after signing in again = %d with %v and %v left", rec.Code, f.users.users, f.sessions.sessions)
	}
	if cookies := rec.Result().Cookies(); len(cookies) != 1 || cookies[0].MaxAge >= 0 {
		t.Errorf("cookies = %v, want the session's cleared", cookies)
	}
}

func TestHealth(t *testing.T) {
	rec := newFixture(t).send(http.MethodGet, "/health", "", "")
	if body := rec.Body.String(); rec.Code != http.StatusOK || !strings.Contains(body, `"status":"ok"`) || !strings.Contains(body, `"commit":"abc123"`) {
		t.Errorf("health = %d %s", rec.Code, body)
	}
}

func TestUnknownPath(t *testing.T) {
	if got := newFixture(t).send(http.MethodGet, "/nope", "", "").Code; got != http.StatusNotFound {
		t.Errorf("unknown path = %d, want 404", got)
	}
}
