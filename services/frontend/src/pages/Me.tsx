import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { PageMeta } from '../components/PageMeta'
import { PlayerStats } from '../components/PlayerStats'
import { SignIn } from '../components/SignIn'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAccount } from '../lib/account'
import { api, type CurrentUser, type PlayerPage } from '../lib/api'
import { forgetResults, sendResults } from '../lib/results'
import { useRequest } from '../lib/useRequest'

interface AccountProps {
  user: CurrentUser
  onChange: (user: CurrentUser | null) => void
}

function Username({ user, onChange }: AccountProps) {
  const [username, setUsername] = useState(user.username)
  const signedOut = useCallback(() => onChange(null), [onChange])
  const { busy, error, run } = useRequest(signedOut)

  const rename = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const renamed = await api.rename(username)
      setUsername(renamed.username)
      onChange(renamed)
    })
  }
  return (
    <section className="account">
      <form onSubmit={rename}>
        <label htmlFor="username">Username</label>
        <div className="account-row">
          <input id="username" value={username} maxLength={30} autoComplete="off" spellCheck={false} onChange={(event) => setUsername(event.target.value)} />
          <button type="submit" className="btn" disabled={busy || username.trim() === user.username}>
            Save
          </button>
        </div>
      </form>
      <p role="alert">{error}</p>
    </section>
  )
}

function Leaving({ onChange }: AccountProps) {
  const signedOut = useCallback(() => onChange(null), [onChange])
  const { busy, error, run } = useRequest(signedOut)
  const signOut = () =>
    run(async () => {
      await api.signOut()
      forgetResults()
      onChange(null)
    })
  const deleteAccount = () => {
    if (!window.confirm('Delete your account and everything saved with it? Any group you own closes. This can’t be undone.')) return
    void run(async () => {
      await api.deleteAccount()
      forgetResults()
      onChange(null)
    })
  }

  return (
    <section className="account">
      <p role="alert">{error}</p>
      <div className="account-row">
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={signOut}>
          Sign out
        </button>
        <button type="button" className="btn btn-quiet" disabled={busy} onClick={deleteAccount}>
          Delete account
        </button>
      </div>
    </section>
  )
}

/** The player's own results, and the switch that lets others see them. */
function OwnPage({ username }: { username: string }) {
  const [page, setPage] = useState<PlayerPage>()
  const [error, setError] = useState('')
  useEffect(() => {
    let left = false
    // What is waiting goes first, so that it's on the page.
    sendResults()
      .then(api.myPage)
      .then(
        (found) => !left && setPage(found),
        () => !left && setError('We couldn’t load your results. Reload to try again.'),
      )
    return () => {
      left = true
    }
  }, [])

  const show = (shown: boolean) => {
    if (!page) return
    setError('')
    setPage({ ...page, public: shown }) // at once, and put back if it fails
    api.showPage(shown).then(setPage, () => {
      setPage(page)
      setError('We couldn’t change that. Try again.')
    })
  }

  return (
    <>
      <p role="alert">{error}</p>
      {page && (
        <>
          <section className="account">
            <label className="account-switch">
              <input type="checkbox" checked={page.public} onChange={(event) => show(event.target.checked)} />
              Show my page to anyone with the link
            </label>
            <p className="text-muted">
              It shows your username, favourites and daily results.{' '}
              {page.public ? <Link to={`/players/${username}`}>/players/{username}</Link> : 'Only you can see it now.'}
            </p>
          </section>
          <PlayerStats page={page} />
        </>
      )}
    </>
  )
}

export function Me({ clientId }: { clientId: string }) {
  const { user, setUser, failed } = useAccount({ ask: true })
  return (
    <main className="page">
      <PageMeta path="/players/me" title="Your page" />
      <header className="page-header">
        <div>
          <Link to="/">← All games</Link>
          <h1>{user?.username ?? 'Your page'}</h1>
        </div>
        <ThemeToggle />
      </header>
      {failed ? (
        <p role="alert">We couldn&rsquo;t load your page. Reload to try again.</p>
      ) : user === undefined ? (
        <p className="text-muted">Loading…</p>
      ) : user ? (
        <>
          <p className="board-link">
            <Link to="/leaderboards">Friends&rsquo; leaderboards</Link>
          </p>
          <Username user={user} onChange={setUser} />
          <OwnPage username={user.username} />
          <Leaving user={user} onChange={setUser} />
        </>
      ) : (
        <SignIn clientId={clientId} reason="Sign in to have a page of your own, with your daily results." onSignedIn={setUser} />
      )}
      <p>
        <Link to="/privacy">Privacy</Link>
      </p>
    </main>
  )
}
