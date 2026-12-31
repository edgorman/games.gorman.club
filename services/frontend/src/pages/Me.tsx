import { useCallback, useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { GoogleSignIn } from '../components/GoogleSignIn'
import { PageMeta } from '../components/PageMeta'
import { PlayerStats } from '../components/PlayerStats'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAccount } from '../lib/account'
import { api, ApiError, type CurrentUser, type PlayerPage } from '../lib/api'
import { readFavourites } from '../lib/favourites'
import { forgetResults, sendResults } from '../lib/results'

/** Runs one request at a time and keeps what went wrong, in words for the player. */
function useRequest(onSignedOut: () => void) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = useCallback(
    async (request: () => Promise<void>) => {
      setBusy(true)
      setError('')
      try {
        await request()
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 401) onSignedOut()
        setError(cause instanceof ApiError ? cause.message : 'Something went wrong. Check your connection and try again.')
      } finally {
        setBusy(false)
      }
    },
    [onSignedOut],
  )
  return { busy, error, run }
}

/** The stars already in this browser go to an account that has none. */
async function saveFirstFavourites() {
  const favourites = readFavourites()
  if (favourites.length === 0) return
  try {
    if ((await api.myPage()).favourites.length === 0) await api.saveFavourites(favourites)
  } catch {
    // The next star saves them.
  }
}

function SignIn({ clientId, onSignedIn }: { clientId: string; onSignedIn: (user: CurrentUser) => void }) {
  const [error, setError] = useState('')
  const signIn = useCallback(
    (idToken: string) => {
      setError('')
      api.signIn(idToken).then(
        (user) => {
          onSignedIn(user)
          sendResults()
          void saveFirstFavourites()
        },
        () => setError('We couldn’t sign you in. Try again.'),
      )
    },
    [onSignedIn],
  )
  return (
    <section className="account">
      <p>Sign in to have a page of your own, with your daily results.</p>
      <GoogleSignIn clientId={clientId} onToken={signIn} />
      <p role="alert">{error}</p>
      <p className="text-muted">You get a random username, which you can change. We don&rsquo;t save your email or your real name, and other players never see them.</p>
    </section>
  )
}

function Settings({ user, onChange }: { user: CurrentUser; onChange: (user: CurrentUser | null) => void }) {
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
  const signOut = () =>
    run(async () => {
      await api.signOut()
      forgetResults()
      onChange(null)
    })
  const deleteAccount = () => {
    if (!window.confirm('Delete your account and everything saved with it? This can’t be undone.')) return
    void run(async () => {
      await api.deleteAccount()
      forgetResults()
      onChange(null)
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
          <OwnPage username={user.username} />
          <Settings user={user} onChange={setUser} />
        </>
      ) : (
        <SignIn clientId={clientId} onSignedIn={setUser} />
      )}
      <p>
        <Link to="/privacy">Privacy</Link>
      </p>
    </main>
  )
}
