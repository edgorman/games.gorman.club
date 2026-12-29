import { useState } from 'react'
import type { View } from './games'

const STORAGE_KEY = 'games_hub_view'

function read(): View {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    return saved === 'latest' || saved === 'favourites' || saved === 'daily' || saved === 'custom' ? saved : 'alphabetical'
  } catch {
    return 'alphabetical'
  }
}

/** The hub's chosen sort, remembered in this browser. */
export function useView(): [View, (view: View) => void] {
  const [view, setView] = useState(read)
  const choose = (next: View) => {
    setView(next)
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Storage is full or blocked, so the choice lasts until the page closes.
    }
  }
  return [view, choose]
}
