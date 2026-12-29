import { useState } from 'react'
import { CustomEditor } from '../components/CustomEditor'
import { GameIcon } from '../components/GameIcon'
import { PageMeta } from '../components/PageMeta'
import { ThemeToggle } from '../components/ThemeToggle'
import { useApp } from '../context/AppContext'
import { useCustom } from '../lib/custom'
import { useDoneToday } from '../lib/dailies'
import { useFavourites } from '../lib/favourites'
import { games as allGames, selectGames, type Game, type View } from '../lib/games'
import { useView } from '../lib/view'

const VIEWS: { view: View; label: string }[] = [
  { view: 'alphabetical', label: 'A–Z' },
  { view: 'latest', label: 'Latest' },
  { view: 'favourites', label: 'Favourites' },
  { view: 'daily', label: 'Daily' },
  { view: 'custom', label: 'Custom' },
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

export function Landing({ games: list = allGames }: { games?: Game[] }) {
  const { config } = useApp()
  const games = list.filter((game) => !game.stagingOnly || config.environment !== 'production')
  const description = 'Free browser games to play alone or around a TV.'
  const [view, setView] = useView()
  const [query, setQuery] = useState('')
  const { favourites, toggleFavourite } = useFavourites()
  const done = useDoneToday()
  const [custom, setCustom] = useCustom()
  const [editing, setEditing] = useState(false)
  const shown = selectGames(games, { view, query, favourites, done, custom })
  const allHidden = view === 'custom' && games.every((game) => custom.hidden.includes(game.slug))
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
            <button key={option.view} type="button" aria-pressed={view === option.view} onClick={() => { setView(option.view); setEditing(false) }}>
              {option.label}
            </button>
          ))}
        </div>
      </div>
      {view === 'custom' && (
        <div className="custom-bar">
          <p className="text-muted">{editing ? 'Drag the games into your order, and untick any you want to hide.' : ''}</p>
          <button type="button" onClick={() => setEditing(!editing)}>
            {editing ? 'Done' : 'Edit order'}
          </button>
        </div>
      )}
      {editing ? (
        <CustomEditor games={games} custom={custom} onChange={setCustom} />
      ) : (
        <ul className="games">
          {shown.map((game) => (
            <li key={game.slug} className={`game-${game.slug}`}>
              <GameCard game={game} done={done.includes(game.slug)} />
              <FavouriteButton game={game} pressed={favourites.includes(game.slug)} onClick={() => toggleFavourite(game.slug)} />
            </li>
          ))}
        </ul>
      )}
      <p role="status" className="text-muted">
        {editing ? '' : allHidden ? 'Every game is hidden. Choose Edit order to bring some back.' : shown.length === 0 ? 'No games match your search.' : noFavourites ? 'No favourites yet. Tap the star on a game to move it to the top.' : ''}
      </p>
    </main>
  )
}
