import type { GameStats, PlayerPage } from '../lib/api'
import { games } from '../lib/games'
import { clock, day, describe } from '../lib/describe'
import { GameIcon } from './GameIcon'

const title = (slug: string) => games.find((game) => game.slug === slug)?.title ?? slug

function average(game: string, value: number): string {
  if (game === 'crossy-mccrossword' || game === 'number-nook') return clock(value)
  if (game === 'letter-rip' || game === 'fairway-finder') return value.toFixed(1)
  if (game === 'millionaire') return `£${Math.round(value).toLocaleString('en-GB')}`
  return Math.round(value).toLocaleString('en-GB')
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
