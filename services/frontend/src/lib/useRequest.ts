import { useCallback, useState } from 'react'
import { ApiError } from './api'

/** Runs one request at a time and keeps what went wrong, in words for the player. */
export function useRequest(onSignedOut: () => void) {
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
