import { useCallback, useEffect, useState } from 'react'

const STORAGE_KEY = 'games_hub_favourites'
const RENAMED: Record<string, string> = { sudoku: 'number-nook' } // browsers may still hold the old slug

function read(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((slug) => typeof slug === 'string').map((slug) => RENAMED[slug] ?? slug) : []
  } catch {
    return []
  }
}

/** The slugs of the games this browser has marked as favourites. */
export function useFavourites(): { favourites: string[]; toggleFavourite: (slug: string) => void } {
  const [favourites, setFavourites] = useState(read)

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setFavourites(read())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const toggleFavourite = useCallback(
    (slug: string) => {
      const next = favourites.includes(slug) ? favourites.filter((other) => other !== slug) : [...favourites, slug]
      setFavourites(next)
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
      } catch {
        // Storage is full or blocked, so the choice lasts until the page closes.
      }
    },
    [favourites],
  )

  return { favourites, toggleFavourite }
}
