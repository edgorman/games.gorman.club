package entity

import (
	"cmp"
	"maps"
	"slices"
	"time"
)

// Entry is what a group knows of one member's daily. Score is nil until they finish.
type Entry struct {
	Score *Score
}

// Day is a group's whole day, kept in one document: entries by account id, then game.
type Day map[string]map[string]Entry

// Row is one member's line on a board. A day's row has a result or is unfinished, and a longer board's
// row counts days.
type Row struct {
	UserID string
	// Place is 0 for a day not finished.
	Place    int
	Score    *Score
	Won      int
	Finished int
}

// Dates are the days up to and including `date`, oldest first.
func Dates(date string, days int) []string {
	dates := make([]string, 0, days)
	for back := days - 1; back >= 0; back-- {
		dates = append(dates, shift(date, -back))
	}
	return dates
}

// ValidDate is whether the string is a date.
func ValidDate(date string) bool {
	_, err := time.Parse(dateLayout, date)
	return err == nil
}

// Open is whether a date is still today somewhere (RESULTS-3).
func Open(date string, now time.Time) bool {
	day, err := time.Parse(dateLayout, date)
	return err == nil && !now.Before(day.Add(-14*time.Hour)) && now.Before(day.Add(36*time.Hour))
}

// place numbers sorted rows, where equals share a place and the next is numbered past them.
func place(rows []Row, equal func(a, b Row) bool) {
	for i := range rows {
		if i > 0 && equal(rows[i-1], rows[i]) {
			rows[i].Place = rows[i-1].Place
		} else {
			rows[i].Place = i + 1
		}
	}
}

// entries are the current members' entries of a game on a date, from the day each joined (GROUPS-3).
func (g Group) entries(date, game string, day Day) map[string]Entry {
	found := map[string]Entry{}
	for userID, member := range g.Members {
		if entry, ok := day[userID][game]; ok && date >= member.Joined {
			found[userID] = entry
		}
	}
	return found
}

func rank(game string, score *Score) int64 { return dailies[game].rank(*score) }

// DayBoard ranks one day, with those who haven't finished last (BOARD-1, BOARD-2).
func (g Group) DayBoard(game, date string, day Day) []Row {
	var finished, unfinished []Row
	for userID, entry := range g.entries(date, game, day) {
		if entry.Score == nil {
			unfinished = append(unfinished, Row{UserID: userID})
		} else {
			finished = append(finished, Row{UserID: userID, Score: entry.Score})
		}
	}
	slices.SortFunc(finished, func(a, b Row) int {
		return cmp.Or(cmp.Compare(rank(game, a.Score), rank(game, b.Score)), cmp.Compare(a.UserID, b.UserID))
	})
	place(finished, func(a, b Row) bool { return rank(game, a.Score) == rank(game, b.Score) })
	slices.SortFunc(unfinished, func(a, b Row) int { return cmp.Compare(a.UserID, b.UserID) })
	return append(finished, unfinished...)
}

// LongBoard ranks several days by days won, then days finished (BOARD-3).
func (g Group) LongBoard(game string, days map[string]Day) []Row {
	totals := map[string]*Row{}
	for date, day := range days {
		board := g.DayBoard(game, date, day)
		for _, row := range board {
			if row.Score == nil {
				continue
			}
			total := totals[row.UserID]
			if total == nil {
				total = &Row{UserID: row.UserID}
				totals[row.UserID] = total
			}
			total.Finished++
			// A day nobody solved has no winner.
			if _, won := dailies[game].value(*row.Score); won && row.Place == 1 {
				total.Won++
			}
		}
	}
	rows := make([]Row, 0, len(totals))
	for _, total := range totals {
		rows = append(rows, *total)
	}
	slices.SortFunc(rows, func(a, b Row) int {
		return cmp.Or(cmp.Compare(b.Won, a.Won), cmp.Compare(b.Finished, a.Finished), cmp.Compare(a.UserID, b.UserID))
	})
	place(rows, func(a, b Row) bool { return a.Won == b.Won && a.Finished == b.Finished })
	return rows
}

// Games are the slugs of those with a daily.
func Games() []string { return slices.Sorted(maps.Keys(dailies)) }

// HasDaily is whether results of the game are kept.
func HasDaily(game string) bool {
	_, ok := dailies[game]
	return ok
}
