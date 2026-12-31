import type { GameStats, PlayerPage, Result } from '../lib/api'
import { games } from '../lib/games'
import { GameIcon } from './GameIcon'

const title = (slug: string) => games.find((game) => game.slug === slug)?.title ?? slug

function clock(milliseconds: number) {
  const seconds = Math.round(milliseconds / 1000)
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const total = (strokes: number[]) => strokes.reduce((sum, hole) => sum + hole, 0)

const count = (n: number, word: string) => `${n.toLocaleString('en-GB')} ${word}${n === 1 ? '' : 's'}`

/** One result, in the game's own terms. */
function describe(game: string, result: Result): string {
  const { points = 0, lines = 0, guesses = 0, strokes = [], time = 0, help = 0, of = 0 } = result
  switch (game) {
    case 'solitaire':
      return `${count(points, 'point')} in ${clock(time)}`
    case 'crossy-mccrossword':
    case 'number-nook':
      return `${clock(time)}${help ? ', with help' : ''}`
    case 'letter-rip':
      return guesses ? `${guesses} ${guesses === 1 ? 'guess' : 'guesses'}` : 'Not found'
    case 'tetris':
      return `${count(points, 'point')}, ${count(lines, 'line')}`
    case 'fairway-finder':
      return `${count(total(strokes), 'stroke')} in ${clock(time)}`
    case 'places':
      return `${points} of ${of}`
    case 'it-hertz':
      return `${points} out of 100`
    case 'millionaire':
      return `£${points.toLocaleString('en-GB')}`
    default:
      return count(points, 'point')
  }
}

function average(game: string, value: number): string {
  if (game === 'crossy-mccrossword' || game === 'number-nook') return clock(value)
  if (game === 'letter-rip' || game === 'fairway-finder') return value.toFixed(1)
  if (game === 'millionaire') return `£${Math.round(value).toLocaleString('en-GB')}`
  return Math.round(value).toLocaleString('en-GB')
}

/** A date of the viewer's own calendar, as 2026-12-31. */
function day(daysAgo = 0) {
  const date = new Date()
  date.setDate(date.getDate() - daysAgo)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

function Card({ stats }: { stats: GameStats }) {
  const { game, played, best, average: mean, streak, streakEnd, last } = stats
  // A streak lasts while today's daily can still extend it.
  const current = streakEnd >= day(1) ? streak : 0
  return (
    <li className="stat-card">
      <h3>
        <GameIcon slug={game} />
        {title(game)}
      </h3>
      {last.date === day() && <p className="stat-today">Today: {describe(game, last)}</p>}
      <dl>
        <div>
          <dt>Played</dt>
          <dd>{played}</dd>
        </div>
        <div>
          <dt>Streak</dt>
          <dd>{current}</dd>
        </div>
        {best && (
          <div>
            <dt>Best</dt>
            <dd>{describe(game, best)}</dd>
          </div>
        )}
        {mean !== undefined && (
          <div>
            <dt>Average</dt>
            <dd>{average(game, mean)}</dd>
          </div>
        )}
      </dl>
    </li>
  )
}

export function PlayerStats({ page }: { page: PlayerPage }) {
  return (
    <section className="player-stats">
      {page.favourites.length > 0 && <p>Favourites: {page.favourites.map(title).join(', ')}</p>}
      <h2>Dailies</h2>
      {page.games.length === 0 ? (
        <p className="text-muted">No results yet. Finish a daily to see it here.</p>
      ) : (
        <ul>
          {page.games.map((stats) => (
            <Card key={stats.game} stats={stats} />
          ))}
        </ul>
      )}
    </section>
  )
}
