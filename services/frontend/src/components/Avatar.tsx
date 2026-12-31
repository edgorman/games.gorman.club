import { Link } from 'react-router-dom'
import { rememberedName } from '../lib/account'

/** The first letter of a username in a circle, or a figure for someone who isn't known. */
export function Face({ name, large }: { name?: string; large?: boolean }) {
  return (
    <span className={large ? 'face face-large' : 'face'} aria-hidden="true">
      {name ? (
        name[0]
      ) : (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
          <circle cx="12" cy="8" r="4" />
          <path d="M5 20c1-4 4-5.5 7-5.5s6 1.5 7 5.5" />
        </svg>
      )}
    </span>
  )
}

/** The link to the player's page, at the top right of every page. */
export function AccountLink({ username }: { username?: string | null }) {
  // Until the account is known, the name it had last time shows.
  const name = username === null ? '' : (username ?? rememberedName())
  return (
    <Link className="account-link" to="/players/me" aria-label={name || (username === null ? 'Sign in' : 'Your page')} title={name || 'Sign in'}>
      <Face name={name} />
    </Link>
  )
}
