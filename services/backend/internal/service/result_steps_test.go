package service

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"reflect"
	"slices"
	"strings"
	"time"

	"github.com/cucumber/godog"

	"github.com/edgorman/games.gorman.club/services/backend/internal/api"
)

// defineResultSteps adds the steps about results and player pages to those of defineSteps.
func defineResultSteps(
	sc *godog.ScenarioContext,
	now *time.Time,
	answer **httptest.ResponseRecorder,
	send func(player, device, method, path string, body any) *httptest.ResponseRecorder,
	signIn func(player, device string) error,
	latest map[string]string,
) {
	// The scenarios' Januaries are the coming one.
	year := time.Now().Year() + 1
	date := func(day int) string { return fmt.Sprintf("%d-01-%02d", year, day) }

	as := func(player, method, path string, body any) error {
		if latest[player] == "" {
			if err := signIn(player, "phone"); err != nil {
				return err
			}
		}
		*answer = send(player, latest[player], method, path, body)
		return nil
	}
	ok := func(want int) error {
		if (*answer).Code != want {
			return fmt.Errorf("got %d %s", (*answer).Code, (*answer).Body)
		}
		return nil
	}
	ownPage := func(player string) (api.PlayerPage, api.GameStats, error) {
		var page api.PlayerPage
		if err := as(player, http.MethodGet, "/users/me/page", nil); err != nil {
			return page, api.GameStats{}, err
		}
		if err := json.Unmarshal((*answer).Body.Bytes(), &page); err != nil {
			return page, api.GameStats{}, err
		}
		i := slices.IndexFunc(page.Games, func(g api.GameStats) bool { return g.Game == "letter-rip" })
		if i < 0 {
			return page, api.GameStats{}, fmt.Errorf("no Letter Rip in %s", (*answer).Body)
		}
		return page, page.Games[i], nil
	}

	sc.Step(`^it is "(\d\d):(\d\d)" UTC on (\d+) January$`, func(hour, minute, day int) error {
		*now = time.Date(year, time.January, day, hour, minute, 0, 0, time.UTC)
		// The clock has jumped, perhaps past the end of a session.
		for player, device := range latest {
			if err := signIn(player, device); err != nil {
				return err
			}
		}
		return nil
	})
	sc.Step(`^(\w+) sends (\d+) guesses for the Letter Rip of (\d+) January$`, func(player string, guesses, day int) error {
		return as(player, http.MethodPut, "/results/letter-rip/"+date(day), api.Score{Guesses: &guesses})
	})
	sc.Step(`^(\w+) sends the result (\{.*\}) for "([^"]*)" on (\d+) January$`, func(player, result, game string, day int) error {
		return as(player, http.MethodPut, "/results/"+game+"/"+date(day), json.RawMessage(result))
	})
	sc.Step(`^(\w+) turns the page (on|off)$`, func(player, state string) error {
		if err := as(player, http.MethodPut, "/users/me/page", api.PageSettings{Public: state == "on"}); err != nil {
			return err
		}
		return ok(http.StatusOK)
	})
	sc.Step(`^(\w+) stars "([^"]*)"$`, func(player, game string) error {
		if err := as(player, http.MethodPut, "/users/me/favourites", api.Favourites{Favourites: []string{game}}); err != nil {
			return err
		}
		return ok(http.StatusNoContent)
	})
	sc.Step(`^a visitor opens the page of "([^"]*)"$`, func(username string) {
		*answer = send("visitor", "", http.MethodGet, "/players/"+username, nil)
	})
	sc.Step(`^the answer is the same as for a username nobody has$`, func() error {
		nobody := send("visitor", "", http.MethodGet, "/players/nobody-at-all", nil)
		if nobody.Code != (*answer).Code || nobody.Body.String() != (*answer).Body.String() {
			return fmt.Errorf("%d %s differs from %d %s", (*answer).Code, (*answer).Body, nobody.Code, nobody.Body)
		}
		return nil
	})
	sc.Step(`^(\w+)'s page shows (\d+) guesses for Letter Rip on (\d+) January$`, func(player string, guesses, day int) error {
		_, stats, err := ownPage(player)
		if err == nil && (stats.Last.Date != date(day) || *stats.Last.Guesses != guesses) {
			err = fmt.Errorf("got %s", (*answer).Body)
		}
		return err
	})
	sc.Step(`^(\w+)'s page shows Letter Rip played (\d+) times?$`, func(player string, played int) error {
		_, stats, err := ownPage(player)
		if err == nil && stats.Played != played {
			err = fmt.Errorf("played %d", stats.Played)
		}
		return err
	})
	sc.Step(`^the page holds only a username, favourites, whether it is on and the games$`, func() error {
		var body map[string]any
		if err := json.Unmarshal((*answer).Body.Bytes(), &body); err != nil {
			return err
		}
		keys := []string{}
		for key := range body {
			keys = append(keys, key)
		}
		slices.Sort(keys)
		if want := []string{"favourites", "games", "public", "username"}; !reflect.DeepEqual(keys, want) {
			return fmt.Errorf("got %s", strings.Join(keys, ", "))
		}
		return nil
	})
	sc.Step(`^the page shows Letter Rip played (\d+) times, best (\d+), average (\d+) and a streak of (\d+)$`,
		func(played, best, average, streak int) error {
			var page api.PlayerPage
			if err := json.Unmarshal((*answer).Body.Bytes(), &page); err != nil {
				return err
			}
			g := page.Games[0]
			if g.Played != played || *g.Best.Guesses != best || *g.Average != float32(average) || g.Streak != streak {
				return fmt.Errorf("got %s", (*answer).Body)
			}
			return nil
		})
	sc.Step(`^the page shows the favourite "([^"]*)"$`, func(game string) error {
		var page api.PlayerPage
		if err := json.Unmarshal((*answer).Body.Bytes(), &page); err != nil {
			return err
		}
		if !slices.Equal(page.Favourites, []string{game}) {
			return fmt.Errorf("got %v", page.Favourites)
		}
		return nil
	})
}
