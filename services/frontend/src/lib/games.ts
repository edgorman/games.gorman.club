import list from '../games.json'

export interface Game {
  slug: string
  title: string
  description: string
  live: boolean
}

export const games: Game[] = list
