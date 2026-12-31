import { Link, NavLink } from 'react-router-dom'
import { AccountLink } from './Avatar'
import { ThemeToggle } from './ThemeToggle'

interface Props {
  title: string
  /** A game is a page of its own, outside the router. */
  game?: { slug: string; title: string }
  username?: string | null
}

export function PageHeader({ title, game, username }: Props) {
  return (
    <header className="page-header">
      <div className="page-title">
        {game ? (
          <a className="back" href={`/${game.slug}/`} aria-label={`Back to ${game.title}`} title={game.title}>
            ‹
          </a>
        ) : (
          <Link className="back" to="/" aria-label="All games" title="All games">
            ‹
          </Link>
        )}
        <h1>{title}</h1>
      </div>
      <div className="header-actions">
        <ThemeToggle />
        <AccountLink username={username} />
      </div>
    </header>
  )
}

export function Tabs() {
  return (
    <nav className="tabs" aria-label="Your pages">
      <NavLink to="/players/me">Profile</NavLink>
      {/* Lit for every game's board, and not for the groups beside it. */}
      <NavLink to="/leaderboards" className={({ isActive }) => (isActive && !location.pathname.startsWith('/leaderboards/groups') ? 'active' : '')}>
        Board
      </NavLink>
      <NavLink to="/leaderboards/groups">Groups</NavLink>
    </nav>
  )
}
