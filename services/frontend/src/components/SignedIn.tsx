import { useCallback, type ReactNode } from 'react'
import { useAccount } from '../lib/account'
import { PageHeader, Tabs } from './PageHeader'
import { SignIn } from './SignIn'

interface Props {
  clientId: string
  game?: { slug: string; title: string }
  children: (onSignedOut: () => void) => ReactNode
}

/** The frame of the leaderboard pages, which are only for someone signed in. */
export function SignedIn({ clientId, game, children }: Props) {
  const { user, setUser, failed } = useAccount({ ask: true })
  const signedOut = useCallback(() => setUser(null), [setUser])
  return (
    <>
      <PageHeader title="Leaderboards" game={game} username={user === undefined ? undefined : (user?.username ?? null)} />
      {user && <Tabs />}
      {failed ? (
        <p role="alert">We couldn&rsquo;t load your groups. Reload to try again.</p>
      ) : user === undefined ? (
        <p className="text-muted">Loading…</p>
      ) : user ? (
        children(signedOut)
      ) : (
        <SignIn clientId={clientId} reason="Sign in to compare daily results with your friends. You can play every game without signing in." onSignedIn={setUser} />
      )}
    </>
  )
}
