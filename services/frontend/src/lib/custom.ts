import { useState } from 'react'
import type { Game } from './games'

const STORAGE_KEY = 'games_hub_custom'

/** Slugs, in the player's own order, and the ones left out of it. */
export interface Custom {
  order: string[]
  hidden: string[]
}

const slugs = (value: unknown): string[] => (Array.isArray(value) ? value.filter((slug) => typeof slug === 'string') : [])

function read(): Custom {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}')
    return { order: slugs(saved?.order), hidden: slugs(saved?.hidden) }
  } catch {
    return { order: [], hidden: [] }
  }
}

/** Every game in the player's order. A game they haven't placed, such as a new one, goes last. */
export function arrange(all: Game[], { order }: Custom): Game[] {
  const place = (game: Game) => (order.includes(game.slug) ? order.indexOf(game.slug) : order.length)
  return [...all].sort((a, b) => place(a) - place(b) || a.title.localeCompare(b.title))
}

/** The hub's custom order, remembered in this browser. */
export function useCustom(): [Custom, (custom: Custom) => void] {
  const [custom, setCustom] = useState(read)
  const save = (next: Custom) => {
    setCustom(next)
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next))
    } catch {
      // Storage is full or blocked, so the order lasts until the page closes.
    }
  }
  return [custom, save]
}
