import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { Face } from '../components/Avatar'
import { PageHeader } from '../components/PageHeader'
import { PageMeta } from '../components/PageMeta'
import { PlayerStats } from '../components/PlayerStats'
import { wasSignedIn } from '../lib/account'
import { api, ApiError, type PlayerPage } from '../lib/api'

/** A player's page as others see it, and as its owner sees it while it is hidden. */
async function find(username: string): Promise<PlayerPage> {
  try {
    return await api.player(username)
  } catch (error) {
    if (wasSignedIn()) {
      const own = await api.myPage().catch(() => undefined)
      if (own && own.username.toLowerCase() === username.toLowerCase()) return own
    }
    throw error
  }
}

export function Player() {
  const { username = '' } = useParams()
  // `of` says whose answer this is, so that the last player's isn't shown under the next name.
  const [found, setFound] = useState<{ of: string; page?: PlayerPage; missing?: boolean }>()

  useEffect(() => {
    let left = false
    find(username).then(
      (page) => !left && setFound({ of: username, page }),
      (error: unknown) => !left && setFound({ of: username, missing: error instanceof ApiError && error.status === 404 }),
    )
    return () => {
      left = true
    }
  }, [username])

  const current = found?.of === username ? found : undefined
  return (
    <main className="page narrow">
      <PageMeta path={`/players/${username}`} title={current?.page?.username ?? 'Player'} />
      <PageHeader title="Player" />
      {current?.page && (
        <section className="card identity-row">
          <Face name={current.page.username} large />
          <div>
            <strong>{current.page.username}</strong>
          </div>
        </section>
      )}
      {!current ? (
        <p className="text-muted">Loading…</p>
      ) : current.page ? (
        <PlayerStats page={current.page} />
      ) : (
        <p role="alert">{current.missing ? 'There’s no page here. The player may have hidden it.' : 'We couldn’t load this page. Reload to try again.'}</p>
      )}
    </main>
  )
}
