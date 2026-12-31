import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { GameIcon } from '../components/GameIcon'
import { PageMeta } from '../components/PageMeta'
import { ThemeToggle } from '../components/ThemeToggle'
import { useApp } from '../context/AppContext'
import { useAccount, wasSignedIn } from '../lib/account'
import { useToday } from '../lib/dailies'
import { useFavourites } from '../lib/favourites'
import { games as allGames, selectGames, type Game, type View } from '../lib/games'
import { sendResults } from '../lib/results'
import { useView } from '../lib/view'

const VIEWS: { view: View; label: string; reversedName?: string }[] = [
  { view: 'alphabetical', label: 'A–Z', reversedName: 'Z–A' },
  { view: 'daily', label: 'Daily', reversedName: 'Daily, finished first' },
  { view: 'favourites', label: 'Favourites' },
]

/** A sort's name, upside down while the sort is reversed. Counting the half turns keeps every turn clockwise. */
function SortLabel({ label, turned }: { label: string; turned: boolean }) {
  const [halfTurns, setHalfTurns] = useState(turned ? 1 : 0)
  if ((halfTurns % 2 === 1) !== turned) setHalfTurns(halfTurns + 1)
  return <span style={{ rotate: `${halfTurns * 180}deg` }}>{label}</span>
}

function GameCard({ game, done }: { game: Game; done: boolean }) {
  const content = (
    <>
      <h2>{game.title}</h2>
      <p>{game.description}</p>
      <span className="game-foot">
        <span className={done ? 'game-status done' : 'game-status'}>{done ? 'Daily done' : game.live ? 'Play' : 'Coming soon'}</span>
        <GameIcon slug={game.slug} />
      </span>
    </>
  )
  // A game is a page of its own, outside the router, so this is a plain link.
  return game.live ? (
    <a className="game-card" href={`/${game.slug}/`}>
      {content}
    </a>
  ) : (
    <div className="game-card">{content}</div>
  )
}

function FavouriteButton({ game, pressed, onClick }: { game: Game; pressed: boolean; onClick: () => void }) {
  return (
    <button type="button" className="favourite" aria-label={`Favourite ${game.title}`} aria-pressed={pressed} onClick={onClick}>
      <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
        <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z" />
      </svg>
    </button>
  )
}

/** Today's date on a calendar page, green once the daily is finished. */
function DailyCalendar({ date, done }: { date: number; done: boolean }) {
  return (
    <span className={done ? 'daily-calendar done' : 'daily-calendar'} role="img" aria-label={done ? 'Daily done' : 'Daily left to play'}>
      <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
        <path d="M8 1v5M18 1v5" />
        <rect x="2" y="3.5" width="22" height="21" rx="4.5" />
        <text x="13" y="19.5" textAnchor="middle">
          {date}
        </text>
      </svg>
    </span>
  )
}

function AccountLink() {
  const [ask] = useState(wasSignedIn)
  const { user } = useAccount({ ask })
  // Anything a game couldn't send goes now.
  useEffect(() => {
    if (ask) sendResults()
  }, [ask])
  return (
    <Link className="account-link" to="/players/me">
      {user ? user.username : user === null ? 'Sign in' : 'Your page'}
    </Link>
  )
}

export function Landing({ games: list = allGames }: { games?: Game[] }) {
  const { config } = useApp()
  const games = list.filter((game) => !game.stagingOnly || config.environment !== 'production')
  const { view, reversed, choose } = useView()
  const [query, setQuery] = useState('')
  const { favourites, toggleFavourite } = useFavourites()
  const { date, done } = useToday()
  const shown = selectGames(games, { view, reversed, query, favourites, done })
  const noFavourites = view === 'favourites' && !games.some((game) => favourites.includes(game.slug))

  return (
    <main className="page">
      <PageMeta path="/" description="Free browser games to play alone or around a TV." />
      <header className="page-header">
        <h1>Games</h1>
        <div className="header-actions">
          {config.googleClientId && <AccountLink />}
          <ThemeToggle />
        </div>
      </header>
      <div className="controls">
        <input
          type="search"
          aria-label="Search games"
          placeholder="Search games"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <div className="views" role="group" aria-label="Sort">
          {VIEWS.map((option) => {
            const turned = reversed && view === option.view
            return (
              <button key={option.view} type="button" aria-label={turned ? option.reversedName : undefined} aria-pressed={view === option.view} onClick={() => choose(option.view)}>
                <SortLabel label={option.label} turned={turned} />
              </button>
            )
          })}
        </div>
      </div>
      <ul className="games">
        {shown.map((game) => (
          <li key={game.slug} className={`game-${game.slug}`}>
            <GameCard game={game} done={done.includes(game.slug)} />
            <div className="game-marks">
              {game.daily && <DailyCalendar date={date} done={done.includes(game.slug)} />}
              <FavouriteButton game={game} pressed={favourites.includes(game.slug)} onClick={() => toggleFavourite(game.slug)} />
            </div>
          </li>
        ))}
      </ul>
      <p role="status" className="text-muted">
        {noFavourites ? 'No favourites yet. Tap the star on a game to add it here.' : shown.length > 0 ? '' : view === 'favourites' ? 'No favourites match your search.' : 'No games match your search.'}
      </p>
    </main>
  )
}
