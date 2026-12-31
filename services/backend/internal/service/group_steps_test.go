package service

import (
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/cucumber/godog"

	"github.com/edgorman/games.gorman.club/services/backend/internal/api"
)

// defineGroupSteps adds the steps about friends' groups and their boards.
func defineGroupSteps(
	sc *godog.ScenarioContext,
	answer **httptest.ResponseRecorder,
	send func(player, device, method, path string, body any) *httptest.ResponseRecorder,
	signIn func(player, device string) error,
	latest map[string]string,
) {
	// The scenarios' Januaries are the coming one.
	year := time.Now().Year() + 1
	date := func(day int) string { return fmt.Sprintf("%d-01-%02d", year, day) }
	groups := map[string]api.Group{} // by name, as first started

	as := func(player, method, path string, body any) error {
		if latest[player] == "" {
			if err := signIn(player, "phone"); err != nil {
				return err
			}
		}
		*answer = send(player, latest[player], method, path, body)
		return nil
	}
	read := func(player, path string, into any) error {
		if err := as(player, http.MethodGet, path, nil); err != nil {
			return err
		}
		if (*answer).Code != http.StatusOK {
			return fmt.Errorf("got %d %s", (*answer).Code, (*answer).Body)
		}
		return json.Unmarshal((*answer).Body.Bytes(), into)
	}
	username := func(player string) (string, error) {
		var account api.CurrentUser
		err := read(player, "/users/me", &account)
		return account.Username, err
	}
	start := func(player, name string, day int) error {
		if err := as(player, http.MethodPost, "/groups", api.NewGroup{Name: name, Date: date(day)}); err != nil {
			return err
		}
		var group api.Group
		if (*answer).Code == http.StatusOK {
			if err := json.Unmarshal((*answer).Body.Bytes(), &group); err != nil {
				return err
			}
			groups[name] = group
		}
		return nil
	}
	join := func(player, name string, day int) error {
		return as(player, http.MethodPost, "/memberships", api.JoinRequest{Code: strings.ToLower(groups[name].Code), Date: date(day)})
	}
	remove := func(player, target, name string) error {
		called, err := username(target)
		if err != nil {
			return err
		}
		return as(player, http.MethodDelete, "/groups/"+groups[name].Id+"/members/"+called, nil)
	}
	board := func(player, game, name string, days, day int, table *godog.Table) error {
		names := map[string]string{} // username to player
		for other := range latest {
			// Someone who has deleted the account has no username.
			if called, err := username(other); err == nil {
				names[called] = other
			}
		}
		var got api.Board
		if err := read(player, fmt.Sprintf("/groups/%s/boards/%s?date=%s&days=%d", groups[name].Id, game, date(day), days), &got); err != nil {
			return err
		}
		lines := []string{}
		for _, row := range got.Rows {
			place, result := "", ""
			if row.Place != nil {
				place = strconv.Itoa(*row.Place)
			}
			switch r := row.Result; {
			case row.Status != nil:
				result = map[api.BoardRowStatus]string{api.Playing: "playing", api.Unfinished: "not finished"}[*row.Status]
			case row.Won != nil:
				result = fmt.Sprintf("%d won %d finished", *row.Won, *row.Finished)
			case r.Strokes != nil:
				total := 0
				for _, hole := range *r.Strokes {
					total += hole
				}
				result = fmt.Sprintf("%d strokes %d", total, *r.Time)
			case r.Guesses != nil && *r.Guesses == 0:
				result = "not found"
			case r.Guesses != nil:
				result = fmt.Sprintf("%d guesses", *r.Guesses)
			default:
				result = fmt.Sprintf("%d points", *r.Points)
			}
			lines = append(lines, strings.Join([]string{place, names[row.Username], result}, "|"))
		}
		want := []string{}
		for _, row := range table.Rows[1:] {
			want = append(want, strings.Join([]string{row.Cells[0].Value, row.Cells[1].Value, row.Cells[2].Value}, "|"))
		}
		if !slices.Equal(lines, want) {
			return fmt.Errorf("got %v, want %v", lines, want)
		}
		return nil
	}

	sc.Step(`^(\w+) starts the group "([^"]*)" on (\d+) January$`, start)
	sc.Step(`^(\w+) starts (\d+) groups on (\d+) January$`, func(player string, count, day int) error {
		for i := range count {
			if err := start(player, fmt.Sprintf("Group %d of %d", i+1, day), day); err != nil {
				return err
			}
			if (*answer).Code != http.StatusOK {
				return fmt.Errorf("got %d %s", (*answer).Code, (*answer).Body)
			}
		}
		return nil
	})
	sc.Step(`^(\w+) joins "([^"]*)" on (\d+) January$`, join)
	sc.Step(`^(\d+) more players join "([^"]*)" on (\d+) January$`, func(count int, name string, day int) error {
		for i := range count {
			if err := join(fmt.Sprintf("friend%d", i), name, day); err != nil {
				return err
			}
			if (*answer).Code != http.StatusOK {
				return fmt.Errorf("got %d %s", (*answer).Code, (*answer).Body)
			}
		}
		return nil
	})
	sc.Step(`^(\w+) types (\d+) wrong codes on (\d+) January$`, func(player string, count, day int) error {
		for range count {
			if err := as(player, http.MethodPost, "/memberships", api.JoinRequest{Code: "ZZZZZZZZ", Date: date(day)}); err != nil {
				return err
			}
			if (*answer).Code != http.StatusNotFound {
				return fmt.Errorf("got %d %s", (*answer).Code, (*answer).Body)
			}
		}
		return nil
	})
	sc.Step(`^(\w+) removes (\w+) from "([^"]*)"$`, remove)
	sc.Step(`^(\w+) leaves "([^"]*)"$`, func(player, name string) error { return remove(player, player, name) })
	sc.Step(`^(\w+) unblocks (\w+) from "([^"]*)"$`, func(player, target, name string) error {
		var mine api.Groups
		if err := read(player, "/groups", &mine); err != nil {
			return err
		}
		called, err := username(target)
		if err != nil {
			return err
		}
		if !slices.Contains(mine.Groups[0].Blocked, called) {
			return fmt.Errorf("%s isn't listed as blocked: %v", target, mine.Groups[0].Blocked)
		}
		return as(player, http.MethodDelete, "/groups/"+groups[name].Id+"/blocked/"+called, nil)
	})
	sc.Step(`^(\w+) begins the "([^"]*)" daily of (\d+) January$`, func(player, game string, day int) error {
		if err := as(player, http.MethodPut, "/starts/"+game+"/"+date(day), nil); err != nil {
			return err
		}
		if (*answer).Code != http.StatusNoContent {
			return fmt.Errorf("got %d %s", (*answer).Code, (*answer).Body)
		}
		return nil
	})
	sc.Step(`^(\w+) looks at the "([^"]*)" board of "([^"]*)" for (\d+) January$`, func(player, game, name string, day int) error {
		return as(player, http.MethodGet, fmt.Sprintf("/groups/%s/boards/%s?date=%s&days=1", groups[name].Id, game, date(day)), nil)
	})
	sc.Step(`^(\w+) has no groups$`, func(player string) error {
		var mine api.Groups
		if err := read(player, "/groups", &mine); err != nil {
			return err
		}
		if len(mine.Groups) != 0 {
			return fmt.Errorf("got %s", (*answer).Body)
		}
		return nil
	})
	sc.Step(`^(\w+) sees that "([^"]*)" holds (.+)$`, func(player, name, members string) error {
		want := []string{}
		for _, member := range strings.Split(members, " and ") {
			called, err := username(member)
			if err != nil {
				return err
			}
			want = append(want, called)
		}
		var mine api.Groups
		if err := read(player, "/groups", &mine); err != nil {
			return err
		}
		got := []string{}
		for _, group := range mine.Groups {
			if group.Name == name {
				for _, member := range group.Members {
					got = append(got, member.Username)
				}
			}
		}
		slices.Sort(got)
		slices.Sort(want)
		if !slices.Equal(got, want) {
			return fmt.Errorf("got %s", (*answer).Body)
		}
		return nil
	})
	sc.Step(`^(\w+)'s "([^"]*)" board of "([^"]*)" for (\d+) January reads:$`, func(player, game, name string, day int, table *godog.Table) error {
		return board(player, game, name, 1, day, table)
	})
	sc.Step(`^(\w+)'s (\d+) day "([^"]*)" board of "([^"]*)" to (\d+) January reads:$`, func(player string, days int, game, name string, day int, table *godog.Table) error {
		return board(player, game, name, days, day, table)
	})
}
