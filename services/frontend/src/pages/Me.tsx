import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Face } from '../components/Avatar'
import { PageHeader, Tabs } from '../components/PageHeader'
import { PageMeta } from '../components/PageMeta'
import { PlayerStats } from '../components/PlayerStats'
import { SignIn } from '../components/SignIn'
import { useAccount } from '../lib/account'
import { api, type CurrentUser, type PlayerPage } from '../lib/api'
import { forgetResults, sendResults } from '../lib/results'
import { useRequest } from '../lib/useRequest'

interface AccountProps {
  user: CurrentUser
  onChange: (user: CurrentUser | null) => void
}

/** Who the player is, and whether others can see their page. */
function Identity({ user, onChange, page, onShow }: AccountProps & { page?: PlayerPage; onShow: (shown: boolean) => void }) {
  const [editing, setEditing] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (editing) input.current?.focus()
  }, [editing])
  const [username, setUsername] = useState(user.username)
  const signedOut = useCallback(() => onChange(null), [onChange])
  const { busy, error, run } = useRequest(signedOut)

  const rename = (event: FormEvent) => {
    event.preventDefault()
    void run(async () => {
      const renamed = await api.rename(username)
      setUsername(renamed.username)
      onChange(renamed)
      setEditing(false)
    })
  }

  return (
    <section className="card account identity">
      {/* Kept in the page while hidden, so that it always holds the player's own name (PLAYERS-3). */}
      <form onSubmit={rename} hidden={!editing}>
          <label htmlFor="username">Username</label>
          <div className="account-row">
            <input ref={input} id="username" value={username} maxLength={30} autoComplete="off" spellCheck={false} onChange={(event) => setUsername(event.target.value)} />
            <button type="submit" className="btn" disabled={busy || username.trim() === user.username}>
              Save
            </button>
            <button
              type="button"
              className="btn btn-quiet"
              onClick={() => {
                setUsername(user.username)
                setEditing(false)
              }}
            >
              Cancel
            </button>
          </div>
      </form>
      {!editing && (
        <div className="identity-row">
          <Face name={user.username} large />
          <div>
            <strong>{user.username}</strong>
            <button type="button" className="text-button" onClick={() => setEditing(true)}>
              Edit name
            </button>
            {page?.public && <Link to={`/players/${user.username}`}>/players/{user.username}</Link>}
          </div>
        </div>
      )}
      <p role="alert">{error}</p>
      {page && (
        <label className="account-switch">
          <span>
            <strong>Public page</strong>
            <span className="text-muted">{page.public ? 'Anyone with the link can see it' : 'Only you can see it'}</span>
          </span>
          <input type="checkbox" role="switch" checked={page.public} onChange={(event) => onShow(event.target.checked)} />
        </label>
      )}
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
    <section className="account leaving">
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

/** The player's own results, under who they are. */
function OwnPage({ user, onChange }: AccountProps) {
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
      <Identity user={user} onChange={onChange} page={page} onShow={show} />
      <p role="alert">{error}</p>
      {page && <PlayerStats page={page} own />}
    </>
  )
}

export function Me({ clientId }: { clientId: string }) {
  const { user, setUser, failed } = useAccount({ ask: true })
  return (
    <main className="page narrow">
      <PageMeta path="/players/me" title="Your page" />
      <PageHeader title="You" username={user === undefined ? undefined : (user?.username ?? null)} />
      {user && <Tabs />}
      {failed ? (
        <p role="alert">We couldn&rsquo;t load your page. Reload to try again.</p>
      ) : user === undefined ? (
        <p className="text-muted">Loading…</p>
      ) : user ? (
        <>
          <OwnPage user={user} onChange={setUser} />
          <Leaving user={user} onChange={setUser} />
        </>
      ) : (
        <SignIn clientId={clientId} reason="Sign in to have a page of your own, with your daily results." onSignedIn={setUser} />
      )}
      <p className="page-note">
        <Link to="/privacy">Privacy</Link>
      </p>
    </main>
  )
}
