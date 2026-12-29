import { useState } from 'react'
import { REVERSIBLE, type View } from './games'

const STORAGE_KEY = 'games_hub_view'
const REVERSED = '-reversed'

interface Sort {
  view: View
  reversed: boolean
}

function read(): Sort {
  try {
    const saved = localStorage.getItem(STORAGE_KEY) ?? ''
    const name = saved.replace(REVERSED, '')
    const view = name === 'favourites' || name === 'daily' ? name : 'alphabetical'
    return { view, reversed: saved.endsWith(REVERSED) && REVERSIBLE.includes(view) }
  } catch {
    return { view: 'alphabetical', reversed: false }
  }
}

/** The hub's chosen sort, remembered in this browser. Choosing the current one again reverses it, if it can be. */
export function useView(): Sort & { choose: (view: View) => void } {
  const [sort, setSort] = useState(read)
  const choose = (view: View) => {
    const next = { view, reversed: view === sort.view && REVERSIBLE.includes(view) && !sort.reversed }
    setSort(next)
    try {
      localStorage.setItem(STORAGE_KEY, next.view + (next.reversed ? REVERSED : ''))
    } catch {
      // Storage is full or blocked, so the choice lasts until the page closes.
    }
  }
  return { ...sort, choose }
}
