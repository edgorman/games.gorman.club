import createClient from 'openapi-fetch'
import type { components, paths } from '../gen/schema'

export type CurrentUser = components['schemas']['CurrentUser']
export type PlayerPage = components['schemas']['PlayerPage']
export type GameStats = components['schemas']['GameStats']
export type Result = components['schemas']['Result']
export type Score = components['schemas']['Score']
export type Group = components['schemas']['Group']
export type BoardRow = components['schemas']['BoardRow']

export class ApiError extends Error {
  status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

async function ok<T>(result: Promise<{ data?: T; error?: unknown; response: Response }>): Promise<T> {
  const { data, error, response } = await result
  if (!response.ok) {
    const told = typeof error === 'object' && error !== null && 'error' in error ? error.error : undefined
    throw new ApiError(response.status, typeof told === 'string' ? told : 'Something went wrong. Try again.')
  }
  return data as T
}

// The session is an HttpOnly cookie on this origin, so the browser sends it and no script holds it.
const client = createClient<paths>({
  baseUrl: `${window.location.origin}/api`,
  fetch: (request) => globalThis.fetch(request),
})

export const api = {
  signIn: (idToken: string) => ok(client.POST('/session', { body: { idToken } })),
  signOut: () => ok<void>(client.DELETE('/session')),
  me: () => ok(client.GET('/users/me')),
  rename: (username: string) => ok(client.PUT('/users/me', { body: { username } })),
  deleteAccount: () => ok<void>(client.DELETE('/users/me')),
  myPage: () => ok(client.GET('/users/me/page')),
  showPage: (show: boolean) => ok(client.PUT('/users/me/page', { body: { public: show } })),
  saveFavourites: (favourites: string[]) => ok<void>(client.PUT('/users/me/favourites', { body: { favourites } })),
  groups: () => ok(client.GET('/groups')),
  createGroup: (name: string, date: string) => ok(client.POST('/groups', { body: { name, date } })),
  joinGroup: (code: string, date: string) => ok(client.POST('/memberships', { body: { code, date } })),
  removeMember: (group: string, username: string) => ok<void>(client.DELETE('/groups/{group}/members/{username}', { params: { path: { group, username } } })),
  unblock: (group: string, username: string) => ok<void>(client.DELETE('/groups/{group}/blocked/{username}', { params: { path: { group, username } } })),
  board: (group: string, game: string, date: string, days: 1 | 7 | 30) => ok(client.GET('/groups/{group}/boards/{game}', { params: { path: { group, game }, query: { date, days } } })),
  player: (username: string) => ok(client.GET('/players/{username}', { params: { path: { username } } })),
}
