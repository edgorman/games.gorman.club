import list from '../games.json'

export interface Game {
  slug: string
  /** Its slug before it was renamed. Old links and saved favourites still use it. */
  was?: string
  title: string
  description: string
  live: boolean
  /** Has a new game every day. */
  daily?: boolean
  /** Never listed or served in production. */
  stagingOnly?: boolean
}

export const games: Game[] = list

/** Where a saved slug points now, as its game may have been renamed since. */
export const currentSlug = (slug: string) => games.find((game) => game.was === slug)?.slug ?? slug

export type View = 'alphabetical' | 'favourites' | 'daily'

interface Selection {
  view: View
  query: string
  favourites: string[]
  /** The games whose daily is finished today. */
  done: string[]
}

export function selectGames(all: Game[], { view, query, favourites, done }: Selection): Game[] {
  const text = query.trim().toLowerCase()
  const found = all.filter((game) => [game.title, game.description].some((field) => field.toLowerCase().includes(text)))
  const rank = (game: Game) => {
    if (view === 'favourites') return favourites.includes(game.slug) ? 0 : 1
    if (view === 'daily') return !game.daily ? 2 : done.includes(game.slug) ? 1 : 0
    return 0
  }
  return found.sort((a, b) => rank(a) - rank(b) || a.title.localeCompare(b.title))
}
