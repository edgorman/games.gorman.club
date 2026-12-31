import { useCallback, useEffect, useState } from 'react'
import { api, ApiError, type Group } from './api'

const GROUP_KEY = 'games_hub_group'

/** The group last looked at. The games' menus read it too (public/leaderboard.js). */
export function rememberedGroup() {
  try {
    return localStorage.getItem(GROUP_KEY) ?? ''
  } catch {
    return ''
  }
}

export function rememberGroup(id: string) {
  try {
    localStorage.setItem(GROUP_KEY, id)
  } catch {
    // The first group shows next time.
  }
}

/** The signed-in player's groups, undefined until they are known. */
export function useGroups(onSignedOut: () => void) {
  const [groups, setGroups] = useState<Group[]>()
  const [failed, setFailed] = useState(false)
  const load = useCallback(async () => setGroups((await api.groups()).groups), [])
  useEffect(() => {
    let left = false
    api.groups().then(
      (found) => !left && setGroups(found.groups),
      (cause: unknown) => {
        if (cause instanceof ApiError && cause.status === 401) onSignedOut()
        else if (!left) setFailed(true)
      },
    )
    return () => {
      left = true
    }
  }, [onSignedOut])
  return { groups, failed, load }
}

/** Hands the text to the device's share sheet, or copies it. Resolves to what to tell the player. */
export async function share(text: string): Promise<string> {
  try {
    if (navigator.share) {
      await navigator.share({ text })
      return ''
    }
    await navigator.clipboard.writeText(text)
    return 'Copied'
  } catch (error) {
    // Closing the share sheet isn't a failure.
    return error instanceof Error && error.name === 'AbortError' ? '' : 'We couldn’t share that.'
  }
}
