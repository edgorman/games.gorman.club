import { useCallback, useState } from 'react'
import { api, type CurrentUser } from '../lib/api'
import { readFavourites } from '../lib/favourites'
import { sendResults } from '../lib/results'
import { GoogleSignIn } from './GoogleSignIn'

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

export function SignIn({ clientId, reason, onSignedIn }: { clientId: string; reason: string; onSignedIn: (user: CurrentUser) => void }) {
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
      <p>{reason}</p>
      <GoogleSignIn clientId={clientId} onToken={signIn} />
      <p role="alert">{error}</p>
      <p className="text-muted">You get a random username, which you can change. We don&rsquo;t save your email or your real name, and other players never see them.</p>
    </section>
  )
}
