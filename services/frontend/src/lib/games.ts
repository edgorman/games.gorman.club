import list from '../games.json'

export interface Game {
  slug: string
  title: string
  description: string
  live: boolean
  /** Never listed or served in production. */
  stagingOnly?: boolean
}

/** Oldest first: a new game goes at the end of games.json. */
export const games: Game[] = list

export type View = 'alphabetical' | 'latest' | 'favourites'

export function selectGames(all: Game[], { view, query, favourites }: { view: View; query: string; favourites: string[] }): Game[] {
  const text = query.trim().toLowerCase()
  const found = all.filter(
    (game) =>
      (view !== 'favourites' || favourites.includes(game.slug)) &&
      [game.title, game.description].some((field) => field.toLowerCase().includes(text)),
  )
  return view === 'latest' ? found.reverse() : found.sort((a, b) => a.title.localeCompare(b.title))
}
