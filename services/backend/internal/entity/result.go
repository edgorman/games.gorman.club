package entity

import (
	"fmt"
	"slices"
	"time"
)

// Score is what a player did in one daily. Which fields a game uses is in `dailies`.
type Score struct {
	// Points, places named, the prize won or a rating out of 100.
	Points *int
	Lines  *int
	// Guesses is 0 when the word wasn't found.
	Guesses *int
	Strokes []int
	// Time is in milliseconds: the time taken, or in State the Obvious the time left.
	Time *int
	// Help counts hints, checks and reveals.
	Help *int
	// Of is how many places there were to name.
	Of *int
}

type Result struct {
	UserID string
	Game   string
	// Date is the player's own calendar date, as 2026-12-31.
	Date      string
	Score     Score
	CreatedAt time.Time
}

// daily is what one game accepts and how it compares two results of a day.
type daily struct {
	check func(Score) bool
	// rank orders a day's results, lowest first.
	rank func(Score) int64
	// value is the figure behind the best and the average. ok is false for a day that wasn't won.
	value func(Score) (value int, ok bool)
}

const (
	maxTime   = 1_000_000_000
	rankShift = 10 * maxTime
)

func within(value *int, lowest, highest int) bool {
	return value != nil && *value >= lowest && *value <= highest
}

// higher ranks more of first, then less of then.
func higher(first, then int) int64 { return int64(-first)*rankShift + int64(then) }

func points(s Score) (int, bool) { return *s.Points, true }

func pointsOnly(highest int) daily {
	return daily{
		check: func(s Score) bool { return within(s.Points, 0, highest) },
		rank:  func(s Score) int64 { return higher(*s.Points, 0) },
		value: points,
	}
}

// puzzle is a grid solved against the clock, where any help ranks below none.
var puzzle = daily{
	check: func(s Score) bool { return within(s.Time, 1, maxTime) && within(s.Help, 0, 10_000) },
	rank:  func(s Score) int64 { return int64(min(*s.Help, 1))*rankShift + int64(*s.Time) },
	value: func(s Score) (int, bool) { return *s.Time, true },
}

func total(strokes []int) int {
	sum := 0
	for _, hole := range strokes {
		sum += hole
	}
	return sum
}

var dailies = map[string]daily{
	"solitaire": {
		check: func(s Score) bool { return within(s.Points, 0, 100_000) && within(s.Time, 1, maxTime) },
		rank:  func(s Score) int64 { return higher(*s.Points, *s.Time) },
		value: points,
	},
	"crossy-mccrossword": puzzle,
	"number-nook":        puzzle,
	"letter-rip": {
		check: func(s Score) bool { return within(s.Guesses, 0, 6) },
		rank: func(s Score) int64 {
			if *s.Guesses == 0 {
				return 7
			}
			return int64(*s.Guesses)
		},
		value: func(s Score) (int, bool) { return *s.Guesses, *s.Guesses > 0 },
	},
	"tetris": {
		check: func(s Score) bool { return within(s.Points, 0, 100_000_000) && within(s.Lines, 0, 100_000) },
		rank:  func(s Score) int64 { return higher(*s.Points, 100_000-*s.Lines) },
		value: points,
	},
	"fairway-finder": {
		check: func(s Score) bool {
			return len(s.Strokes) == 9 && !slices.ContainsFunc(s.Strokes, func(n int) bool { return n < 1 || n > 10 }) &&
				within(s.Time, 1, maxTime)
		},
		rank:  func(s Score) int64 { return int64(total(s.Strokes))*rankShift + int64(*s.Time) },
		value: func(s Score) (int, bool) { return total(s.Strokes), true },
	},
	"places": {
		check: func(s Score) bool {
			return within(s.Of, 1, 10_000) && within(s.Points, 0, *s.Of) && within(s.Time, 0, maxTime)
		},
		rank:  func(s Score) int64 { return higher(*s.Points, maxTime-*s.Time) },
		value: points,
	},
	"booster-catch": pointsOnly(1000),
	"it-hertz":      pointsOnly(100),
	"word-tiles":    pointsOnly(10_000),
	"millionaire":   pointsOnly(1_000_001),
}

const dateLayout = "2006-01-02"

// Validate refuses a result that can't have happened (RESULTS-3, RESULTS-4).
func (r Result) Validate(now time.Time) error {
	game, ok := dailies[r.Game]
	if !ok {
		return ValidationError{Field: "game", Message: "has no daily"}
	}
	day, err := time.Parse(dateLayout, r.Date)
	if err != nil {
		return ValidationError{Field: "date", Message: fmt.Sprintf("must look like %s", dateLayout)}
	}
	// A date is today somewhere from 14 hours before it starts in UTC until 36 hours after.
	if now.Before(day.Add(-14*time.Hour)) || !now.Before(day.Add(36*time.Hour)) {
		return ValidationError{Field: "date", Message: "is closed"}
	}
	if !game.check(r.Score) {
		return ValidationError{Field: "result", Message: "isn't possible"}
	}
	return nil
}

// Rank orders the results of one game and day, lowest first.
func (r Result) Rank() int64 { return dailies[r.Game].rank(r.Score) }
