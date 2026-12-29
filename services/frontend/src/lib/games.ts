import list from '../games.json'
import { arrange, type Custom } from './custom'

export interface Game {
  slug: string
  title: string
  description: string
  live: boolean
  /** Has a new game every day. */
  daily?: boolean
  /** Never listed or served in production. */
  stagingOnly?: boolean
}

/** Oldest first: a new game goes at the end of games.json. */
export const games: Game[] = list

export type View = 'alphabetical' | 'latest' | 'favourites' | 'daily' | 'custom'

interface Selection {
  view: View
  query: string
  favourites: string[]
  /** The games whose daily is finished today. */
  done: string[]
  custom: Custom
}

export function selectGames(all: Game[], { view, query, favourites, done, custom }: Selection): Game[] {
  const text = query.trim().toLowerCase()
  const found = all.filter((game) => [game.title, game.description].some((field) => field.toLowerCase().includes(text)))
  if (view === 'custom') return arrange(found, custom).filter((game) => !custom.hidden.includes(game.slug))
  if (view === 'latest') return found.reverse()
  const rank = (game: Game) => {
    if (view === 'favourites') return favourites.includes(game.slug) ? 0 : 1
    if (view === 'daily') return !game.daily ? 2 : done.includes(game.slug) ? 1 : 0
    return 0
  }
  return found.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title))
}
