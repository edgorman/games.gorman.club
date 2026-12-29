import { useState } from 'react'
import { GameIcon } from '../components/GameIcon'
import { PageMeta } from '../components/PageMeta'
import { ThemeToggle } from '../components/ThemeToggle'
import { useApp } from '../context/AppContext'
import { useDoneToday } from '../lib/dailies'
import { useFavourites } from '../lib/favourites'
import { games as allGames, selectGames, type Game, type View } from '../lib/games'
import { useView } from '../lib/view'

const VIEWS: { view: View; label: string }[] = [
  { view: 'alphabetical', label: 'A–Z' },
  { view: 'daily', label: 'Daily' },
  { view: 'favourites', label: 'Favourites' },
]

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

/** Stands where the star does while the hub is sorted by Daily. */
function DailyBox({ done }: { done: boolean }) {
  return (
    <span className="daily-box" role="img" aria-label={done ? 'Daily done' : 'Daily left to play'}>
      <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <rect x="3" y="3" width="18" height="18" rx="4" />
        {done && <path d="m7.5 12.5 3 3 6-7" />}
      </svg>
    </span>
  )
}

export function Landing({ games: list = allGames }: { games?: Game[] }) {
  const { config } = useApp()
  const games = list.filter((game) => !game.stagingOnly || config.environment !== 'production')
  const description = 'Free browser games to play alone or around a TV.'
  const [view, setView] = useView()
  const [query, setQuery] = useState('')
  const { favourites, toggleFavourite } = useFavourites()
  const done = useDoneToday()
  const shown = selectGames(games, { view, query, favourites, done })
  const noFavourites = view === 'favourites' && !games.some((game) => favourites.includes(game.slug))

  return (
    <main className="page">
      <PageMeta path="/" description={description} />
      <header className="page-header">
        <div>
          <h1>Games</h1>
          <p className="text-muted">{description}</p>
        </div>
        <ThemeToggle />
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
          {VIEWS.map((option) => (
            <button key={option.view} type="button" aria-pressed={view === option.view} onClick={() => setView(option.view)}>
              {option.label}
            </button>
          ))}
        </div>
      </div>
      <ul className="games">
        {shown.map((game) => (
          <li key={game.slug} className={`game-${game.slug}`}>
            <GameCard game={game} done={view !== 'daily' && done.includes(game.slug)} />
            {view !== 'daily' ? (
              <FavouriteButton game={game} pressed={favourites.includes(game.slug)} onClick={() => toggleFavourite(game.slug)} />
            ) : (
              game.daily && <DailyBox done={done.includes(game.slug)} />
            )}
          </li>
        ))}
      </ul>
      <p role="status" className="text-muted">
        {shown.length === 0 ? 'No games match your search.' : noFavourites ? 'No favourites yet. Tap the star on a game to move it to the top.' : ''}
      </p>
    </main>
  )
}
