import { refuse } from './refuse.js'

export { Lobby } from './lobby.js'
export { Room } from './room.js'

const REFUSED = { busy: 503, 'too-many': 429 }

/**
 * POST /api/rooms {game, days}                opens a room: 201 {code, key}, or {error}. The key makes its holder the host. days: true is for
 *                                             a game that lasts for days, and keeps the room open for longer
 * POST /api/rooms {game, random: true, not}  finds a round with space, or opens one with no host: {code}. `not` is a code to pass over
 * GET  /api/rooms/<code>?game=&role=&key=     joins it, as a WebSocket. role is host, stage or player
 */
export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    if (!sameSite(request, url)) return Response.json({ error: 'other-site' }, { status: 403 })

    if (url.pathname === '/api/rooms' && request.method === 'POST') {
      const { game, random, not, days } = (await request.json().catch(() => null)) ?? {}
      if (typeof game !== 'string' || !/^[a-z0-9-]{1,40}$/.test(game)) return Response.json({ error: 'bad-message' }, { status: 400 })
      const lobby = env.LOBBY.getByName('lobby')
      const { refused, ...opened } = await (random === true ? lobby.find(network(request), game, not) : lobby.open(network(request), game, { days: days === true }))
      return refused ? Response.json({ error: refused }, { status: REFUSED[refused] }) : Response.json(opened, { status: 201 })
    }

    const code = /^\/api\/rooms\/([^/]+)$/.exec(url.pathname)?.[1]
    if (!code) return Response.json({ error: 'not-found' }, { status: 404 })
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') return Response.json({ error: 'not-a-websocket' }, { status: 426 })
    // Checked here so that a mistyped code doesn't wake a room.
    return /^[A-Z]{4}$/.test(code) ? env.ROOM.getByName(code).fetch(request) : refuse('no-room')
  },
}

/** Browsers let any site open a WebSocket to any other, and always say which site is asking. */
function sameSite(request, url) {
  const origin = request.headers.get('Origin')
  return !origin || (URL.canParse(origin) && new URL(origin).host === url.host)
}

/** The caller's address. One home has a whole IPv6 /64, so only that part of it counts. */
function network(request) {
  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  return address.includes(':') ? address.split('::')[0].split(':').slice(0, 4).join(':') : address
}
