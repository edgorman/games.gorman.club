/** The results the games keep until they are sent. public/leaderboard.js does the sending, here as in the games. */
const STORAGE_KEY = 'games_hub_results'

declare global {
  interface Window {
    Leaderboard?: { flush: () => Promise<void> }
  }
}

/** Sends what is waiting, for a signed-in player. Resolves once it has been tried. */
export function sendResults(): Promise<void> {
  if (window.Leaderboard) return window.Leaderboard.flush()
  return new Promise((resolve) => {
    const script = document.createElement('script')
    script.src = '/leaderboard.js'
    // It flushes as it loads, and a second call waits for that.
    script.onload = () => resolve(window.Leaderboard?.flush())
    script.onerror = () => resolve()
    document.head.append(script)
  })
}

/** Signing out drops them, so that they can't reach the next player's account. */
export function forgetResults() {
  try {
    localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Storage is blocked, so there is nothing to drop.
  }
}
