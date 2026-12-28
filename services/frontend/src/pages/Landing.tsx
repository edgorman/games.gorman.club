import { PageMeta } from '../components/PageMeta'
import { ThemeToggle } from '../components/ThemeToggle'
import { games as allGames, type Game } from '../lib/games'

function GameCard({ game }: { game: Game }) {
  const content = (
    <>
      <h2>{game.title}</h2>
      <p>{game.description}</p>
      <span className="game-status">{game.live ? 'Play' : 'Coming soon'}</span>
    </>
  )
  const className = `game-card game-${game.slug}`
  // A game is a page of its own, outside the router, so this is a plain link.
  return game.live ? (
    <a className={className} href={`/${game.slug}/`}>
      {content}
    </a>
  ) : (
    <div className={className}>{content}</div>
  )
}

export function Landing({ games = allGames }: { games?: Game[] }) {
  const description = 'Free browser games to play alone or around a TV.'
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
      <ul className="games">
        {games.map((game) => (
          <li key={game.slug}>
            <GameCard game={game} />
          </li>
        ))}
      </ul>
    </main>
  )
}
