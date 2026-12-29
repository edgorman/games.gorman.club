import { useEffect, useState } from 'react'

const STORAGE_KEY = 'games_dailies_done' // written by public/menu.js

interface Today {
  /** The day of the month. */
  date: number
  /** The slugs of the games whose daily this browser has finished today. */
  done: string[]
}

function read(): Today {
  const now = new Date()
  const date = now.getDate()
  const today = [now.getFullYear(), now.getMonth() + 1, date].map((part) => String(part).padStart(2, '0')).join('-')
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return { date, done: Object.entries(saved ?? {}).flatMap(([slug, day]) => (day === today ? [slug] : [])) }
  } catch {
    return { date, done: [] }
  }
}

export function useToday(): Today {
  const [today, setToday] = useState(read)

  useEffect(() => {
    // Back from a game, in another tab or on a new day.
    const refresh = () => setToday(read())
    window.addEventListener('pageshow', refresh)
    window.addEventListener('storage', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.removeEventListener('pageshow', refresh)
      window.removeEventListener('storage', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return today
}
