import { useEffect, useState } from 'react'
import { currentSlug } from './games'

const STORAGE_KEY = 'games_dailies_done' // written by public/menu.js

function read(): string[] {
  const now = new Date()
  const today = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return Object.entries(saved ?? {}).flatMap(([slug, day]) => (day === today ? [currentSlug(slug)] : []))
  } catch {
    return []
  }
}

/** The slugs of the games whose daily this browser has finished today. */
export function useDoneToday(): string[] {
  const [done, setDone] = useState(read)

  useEffect(() => {
    // Back from a game, in another tab or on a new day.
    const refresh = () => setDone(read())
    window.addEventListener('pageshow', refresh)
    window.addEventListener('storage', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('storage', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return done
}
