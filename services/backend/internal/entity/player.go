package entity

import (
	"regexp"
	"time"
)

// GameStats is a player's running figures for one game, so that a page is one read.
type GameStats struct {
	Played int
	// Won and Total make the average.
	Won   int
	Total int
	Best  *Result
	Last  Result
	// Streak is the days in a row won, ending on StreakEnd.
	Streak    int
	StreakEnd string
}

// Player is what an account has saved beyond its name.
type Player struct {
	// Public is whether anyone may open the player's page.
	Public     bool
	Favourites []string
	Games      map[string]GameStats
	Guard      Guard
}

// shift moves a date by whole days. A date that doesn't parse, as of no streak, stays unmatched.
func shift(date string, days int) string {
	day, err := time.Parse(dateLayout, date)
	if err != nil {
		return ""
	}
	return day.AddDate(0, 0, days).Format(dateLayout)
}

// Add counts a valid result into the figures.
func (p *Player) Add(result Result) {
	stats := p.Games[result.Game]
	stats.Played++
	if result.Date > stats.Last.Date {
		stats.Last = result
	}
	value, won := dailies[result.Game].value(result.Score)
	switch {
	case !won:
		if result.Date >= stats.StreakEnd {
			stats.Streak, stats.StreakEnd = 0, result.Date
		}
	case result.Date == shift(stats.StreakEnd, 1):
		stats.Streak, stats.StreakEnd = stats.Streak+1, result.Date
	case result.Date > stats.StreakEnd:
		stats.Streak, stats.StreakEnd = 1, result.Date
	case result.Date == shift(stats.StreakEnd, -stats.Streak):
		// Yesterday's result arrived after today's.
		stats.Streak++
	}
	if won {
		stats.Won++
		stats.Total += value
		if stats.Best == nil || result.Rank() < stats.Best.Rank() {
			stats.Best = &result
		}
	}
	if p.Games == nil {
		p.Games = map[string]GameStats{}
	}
	p.Games[result.Game] = stats
}

const maxFavourites = 50

var slugPattern = regexp.MustCompile(`^[a-z0-9-]{1,40}$`)

// CheckFavourites refuses anything that isn't a short list of game slugs.
func CheckFavourites(favourites []string) error {
	if len(favourites) > maxFavourites {
		return ValidationError{Field: "favourites", Message: "are too many"}
	}
	for _, slug := range favourites {
		if !slugPattern.MatchString(slug) {
			return ValidationError{Field: "favourites", Message: "must be games"}
		}
	}
	return nil
}
