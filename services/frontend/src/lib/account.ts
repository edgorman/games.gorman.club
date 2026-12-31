import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, type CurrentUser } from './api'

// Scripts can't see the session, so this remembers that there is one. Without it the hub would wake the
// backend for every visitor.
const STORAGE_KEY = 'games_hub_signed_in'

export function wasSignedIn(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== null
  } catch {
    return false
  }
}

// The games show its first letter as the player's avatar (public/header.js).
const NAME_KEY = 'games_hub_name'

export function rememberedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? ''
  } catch {
    return ''
  }
}

function remember(user: CurrentUser | null) {
  try {
    if (user) {
      localStorage.setItem(STORAGE_KEY, '1')
      localStorage.setItem(NAME_KEY, user.username)
    } else {
      localStorage.removeItem(STORAGE_KEY)
      localStorage.removeItem(NAME_KEY)
    }
  } catch {
    // Storage is blocked, so the hub shows "Sign in" and the player's own page still works.
  }
}

/** `user` is null for a visitor who isn't signed in, and undefined until that is known. */
export function useAccount({ ask }: { ask: boolean }) {
  const [user, setUserState] = useState<CurrentUser | null | undefined>(ask ? undefined : null)
  const [failed, setFailed] = useState(false)

  const setUser = useCallback((next: CurrentUser | null) => {
    remember(next)
    setFailed(false)
    setUserState(next)
  }, [])

  useEffect(() => {
    if (!ask) return
    let left = false
    api.me().then(
      (found) => {
        if (!left) setUser(found)
      },
      (error: unknown) => {
        if (left) return
        if (error instanceof ApiError && error.status === 401) setUser(null)
        else setFailed(true)
      },
    )
    return () => {
      left = true
    }
  }, [ask, setUser])

  return { user, setUser, failed }
}
