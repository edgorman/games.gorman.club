import list from '../games.json'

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

export const games: Game[] = list

export type View = 'alphabetical' | 'favourites' | 'daily'

/** The views that a second tap turns round. */
export const REVERSIBLE: readonly View[] = ['alphabetical', 'daily']

interface Selection {
  view: View
  /** Z–A, or finished dailies before the ones left to play. */
  reversed: boolean
  query: string
  favourites: string[]
  /** The games whose daily is finished today. */
  done: string[]
}

export function selectGames(all: Game[], { view, reversed, query, favourites, done }: Selection): Game[] {
  const text = query.trim().toLowerCase()
  const listed = view === 'favourites' ? all.filter((game) => favourites.includes(game.slug)) : all
  const found = listed.filter((game) => [game.title, game.description].some((field) => field.toLowerCase().includes(text)))
  const rank = (game: Game) => {
    if (view === 'daily') return !game.daily ? 2 : done.includes(game.slug) !== reversed ? 1 : 0
    return 0
  }
  const direction = view === 'alphabetical' && reversed ? -1 : 1
  return found.sort((a, b) => rank(a) - rank(b) || direction * a.title.localeCompare(b.title))
}
