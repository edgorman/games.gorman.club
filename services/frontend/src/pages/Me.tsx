import { useCallback, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { GoogleSignIn } from '../components/GoogleSignIn'
import { PageMeta } from '../components/PageMeta'
import { ThemeToggle } from '../components/ThemeToggle'
import { useAccount } from '../lib/account'
import { api, ApiError, type CurrentUser } from '../lib/api'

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

function SignIn({ clientId, onSignedIn }: { clientId: string; onSignedIn: (user: CurrentUser) => void }) {
  const [error, setError] = useState('')
  const signIn = useCallback(
    (idToken: string) => {
      setError('')
      api.signIn(idToken).then(onSignedIn, () => setError('We couldn’t sign you in. Try again.'))
    },
    [onSignedIn],
  )
  return (
    <section className="account">
      <p>Sign in to have a page of your own.</p>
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
  const signOut = () => run(async () => onChange(await api.signOut().then(() => null)))
  const deleteAccount = () => {
    if (!window.confirm('Delete your account and everything saved with it? This can’t be undone.')) return
    void run(async () => onChange(await api.deleteAccount().then(() => null)))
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
        <Settings user={user} onChange={setUser} />
      ) : (
        <SignIn clientId={clientId} onSignedIn={setUser} />
      )}
    </main>
  )
}
