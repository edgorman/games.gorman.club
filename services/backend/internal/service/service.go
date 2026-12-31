package service

import (
	"log/slog"
	"net/http"
	"time"

	"github.com/edgorman/games.gorman.club/services/backend/internal/api"
	"github.com/edgorman/games.gorman.club/services/backend/internal/repository"
)

type Config struct {
	Environment string
	Commit      string
	Logger      *slog.Logger
	// Now is the clock, which only tests replace.
	Now func() time.Time
}

type Service struct {
	cfg      Config
	users    repository.UserRepository
	sessions repository.SessionRepository
	verifier repository.TokenVerifier
	players  repository.PlayerRepository
	groups   repository.GroupRepository
	// public holds the routes that need no session, as "METHOD /path".
	public map[string]bool
}

func New(
	cfg Config,
	users repository.UserRepository,
	sessions repository.SessionRepository,
	verifier repository.TokenVerifier,
	players repository.PlayerRepository,
	groups repository.GroupRepository,
) *Service {
	public, err := publicRoutes()
	if err != nil {
		panic("service: reading the embedded OpenAPI spec: " + err.Error())
	}
	if cfg.Logger == nil {
		cfg.Logger = slog.Default()
	}
	if cfg.Now == nil {
		cfg.Now = time.Now
	}
	return &Service{cfg: cfg, users: users, sessions: sessions, verifier: verifier, players: players, groups: groups, public: public}
}

// publicRoutes are the operations the spec declares without `security`. Every other route needs a session.
func publicRoutes() (map[string]bool, error) {
	spec, err := api.GetSwagger()
	if err != nil {
		return nil, err
	}
	public := map[string]bool{}
	for path, item := range spec.Paths.Map() {
		for method, operation := range item.Operations() {
			if operation.Security == nil || len(*operation.Security) == 0 {
				public[method+" "+path] = true
			}
		}
	}
	return public, nil
}

func (s *Service) now() time.Time { return s.cfg.Now().UTC() }

// internalError hides the cause from the caller and logs it.
func (s *Service) internalError(w http.ResponseWriter, r *http.Request, err error) {
	s.cfg.Logger.Error("request failed", "route", r.Pattern, "error", err)
	writeError(w, http.StatusInternalServerError, "internal error")
}

// Handler has no CORS and no rate limit: requests arrive only through the site's Worker, which has
// both covered (docs/decisions/0009-backend.md).
func (s *Service) Handler() http.Handler {
	mux := http.NewServeMux()
	api.HandlerWithOptions(s, api.StdHTTPServerOptions{BaseRouter: mux})
	private := s.requireSession(mux)
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if _, pattern := mux.Handler(r); pattern == "" || s.public[pattern] {
			mux.ServeHTTP(w, r)
			return
		}
		private(w, r)
	})
}
