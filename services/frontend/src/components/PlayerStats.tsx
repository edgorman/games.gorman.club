import type { GameStats, PlayerPage, Result } from '../lib/api'
import { clock, day, describe } from '../lib/describe'
import { games } from '../lib/games'
import { GameIcon } from './GameIcon'

const title = (slug: string) => games.find((game) => game.slug === slug)?.title ?? slug
const dailies = games.filter((game) => game.live && game.daily)

function average(game: string, value: number): string {
  if (game === 'crossy-mccrossword' || game === 'number-nook') return clock(value)
  if (game === 'letter-rip' || game === 'fairway-finder') return value.toFixed(1)
  if (game === 'millionaire') return `£${Math.round(value).toLocaleString('en-GB')}`
  return Math.round(value).toLocaleString('en-GB')
}

const playedToday = (last: Result) => last.date === day()

/** Every daily as a tile, lit once today's is played. */
function Today({ games: played, own }: { games: GameStats[]; own: boolean }) {
  const done = new Set(played.filter((stats) => playedToday(stats.last)).map((stats) => stats.game))
  return (
    <section className="block">
      <div className="block-head">
        <h2>Today</h2>
        <span>
          {done.size} of {dailies.length} played
        </span>
      </div>
      <ul className="today-grid">
        {dailies.map((game) => {
          const label = `${game.title}, ${done.has(game.slug) ? 'played' : 'not played'}`
          const icon = <GameIcon slug={game.slug} />
          return (
            <li key={game.slug}>
              {own ? (
                <a className={done.has(game.slug) ? 'tile tile-done' : 'tile'} href={`/${game.slug}/`} aria-label={label} title={label}>
                  {icon}
                </a>
              ) : (
                <span className={done.has(game.slug) ? 'tile tile-done' : 'tile'} role="img" aria-label={label} title={label}>
                  {icon}
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Row({ stats, open }: { stats: GameStats; open: boolean }) {
  const { game, played, best, average: mean, streak, streakEnd, last } = stats
  // A streak lasts while today's daily can still extend it.
  const current = streakEnd >= day(1) ? streak : 0
  return (
    <li>
      <details open={open}>
        <summary>
          <GameIcon slug={game} />
          <span>
            <strong>{title(game)}</strong>
            <span className="text-muted">{playedToday(last) ? `Today: ${describe(game, last)}` : `Last: ${describe(game, last)}`}</span>
          </span>
        </summary>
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
      </details>
    </li>
  )
}

export function PlayerStats({ page, own = false }: { page: PlayerPage; own?: boolean }) {
  return (
    <>
      <Today games={page.games} own={own} />
      <section className="block">
        <div className="block-head">
          <h2>{own ? 'Your games' : 'Games'}</h2>
        </div>
        {page.favourites.length > 0 && <p className="text-muted">Favourites: {page.favourites.map(title).join(', ')}</p>}
        {page.games.length === 0 ? (
          <p className="text-muted">No results yet. Finish a daily to see it here.</p>
        ) : (
          <ul className="card game-rows">
            {page.games.map((stats, i) => (
              <Row key={stats.game} stats={stats} open={i === 0} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
