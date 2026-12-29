import { DurableObject } from 'cloudflare:workers'
import { limits } from './limits.js'
import { close, refuse } from './refuse.js'

const OPEN = 1

/**
 * One room. It passes messages on and remembers the latest of each, and knows nothing about any game.
 * It sleeps between messages (docs/decisions/0007-realtime.md), so what must last is in storage or on the socket.
 *
 * Device to room: {t:'state', data} host only, to everyone. {t:'mine', data} player only, to everyone.
 *                 {t:'say', data} to the host. {t:'leave'}. {t:'end'} host only.
 * Room to device: {t:'welcome', id, key, state, players, here}, {t:'state', data}, {t:'mine', id, data},
 *                 {t:'say', id, data}, {t:'here', here}, {t:'bye', reason} last of all: don't come back.
 *                 A player who leaves is a 'mine' with no data.
 * A random round has no host and no stages: everyone in it is a player.
 */
export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.kv = ctx.storage.kv
    this.limits = limits(env)
    this.sent = new WeakMap()
    // Answers a device's check that the line is alive without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  /** `host` is the host's key, or null for a random round. */
  async open(code, game, host, days = false) {
    await this.clear()
    const now = Date.now()
    this.kv.put('room', { code, game, opened: now, host, days, players: [] })
    this.kv.put('used', now)
    if (host === null) this.kv.put('empty', now)
    await this.ctx.storage.setAlarm(this.due())
  }

  async fetch(request) {
    const query = new URL(request.url).searchParams
    const room = this.kv.get('room')
    if (!room) return refuse('no-room')
    if (query.get('game') !== room.game) return refuse('other-game')

    const role = query.get('role')
    const member = this.member(room, role, query.get('key'))
    if (member.refused) return refuse(member.refused)
    const { id, key, instead } = member
    const before = this.sockets().filter((socket) => socket.deserializeAttachment().id === id)
    // The host always gets back in, or a full room would have nobody in control.
    if (role !== 'host' && this.sockets().length - before.length >= this.limits.devices) return refuse('full')
    for (const socket of before) close(socket, 'replaced')
    this.kv.put('room', room)
    if (instead) this.kv.delete(`mine:${instead}`)
    this.kv.delete('empty')
    this.used()

    const { 0: client, 1: server } = new WebSocketPair()
    this.ctx.acceptWebSocket(server)
    server.serializeAttachment({ id, role })
    const players = Object.fromEntries(room.players.map((player) => [player.id, this.kv.get(`mine:${player.id}`) ?? null]))
    this.send(server, { t: 'welcome', id, key, state: this.kv.get('state') ?? null, players, here: this.here() })
    this.tellHere(server)
    return new Response(null, { status: 101, webSocket: client })
  }

  /** Finds who is joining, by the private key they were given, or adds them to `room`, `instead` of a player who has gone. */
  member(room, role, key) {
    if (room.host === null && role !== 'player') return { refused: 'bad-message' }
    if (role === 'stage') return { id: `stage-${crypto.randomUUID()}` }
    if (role === 'host') return key === room.host ? { id: 'host', key } : { refused: 'host-taken' }
    if (role !== 'player') return { refused: 'bad-message' }
    const known = room.players.find((player) => player.key === key)
    if (known) return known
    if (!this.space(room)) return { refused: 'full' }
    const player = { id: crypto.randomUUID().slice(0, 8), key: crypto.randomUUID() }
    let instead
    if (room.players.length >= this.limits.devices) {
      if (room.days) return { refused: 'full' } // whoever isn't here is only between turns
      const here = this.here().players
      const gone = room.players.findIndex(({ id }) => !here.includes(id))
      if (gone < 0) return { refused: 'full' }
      instead = room.players.splice(gone, 1)[0].id
    }
    room.players.push(player)
    return { ...player, instead }
  }

  /** A random round keeps the place of a player whose phone is locked, so a newcomer never takes it. */
  space(room) {
    return room.host !== null || (room.players.length < this.limits.devices && Date.now() - room.opened < this.limits.newcomersFor)
  }

  /** How many are playing this random round now, or -1 if it can't take another. */
  playing() {
    const room = this.kv.get('room')
    return room && this.space(room) ? this.here().players.length : -1
  }

  async webSocketMessage(socket, raw) {
    if (socket.readyState !== OPEN) return
    if (this.tooFast(socket)) return close(socket, 'too-fast')
    if (typeof raw !== 'string') return close(socket, 'bad-message')
    if (new TextEncoder().encode(raw).length > this.limits.messageBytes) return close(socket, 'too-big')
    let message
    try {
      message = JSON.parse(raw)
    } catch {
    }
    const { id, role } = socket.deserializeAttachment()
    const data = message?.data ?? null
    this.used()

    switch (`${role} ${message?.t}`) {
      case 'host state':
        this.kv.put('state', data)
        return this.tell({ t: 'state', data }, socket)
      case 'player mine':
        this.kv.put(`mine:${id}`, data)
        return this.tell({ t: 'mine', id, data }, socket)
      case 'player say':
      case 'stage say':
        return this.tell({ t: 'say', id, data }, socket, 'host')
      case 'host end':
        return this.end()
      case 'player leave':
        return this.leave(socket, id)
      default:
        close(socket, 'bad-message')
    }
  }

  webSocketClose(socket) {
    return this.gone(socket)
  }

  webSocketError(socket) {
    return this.gone(socket)
  }

  /** Nobody ends a random round, so it closes soon after its last player has gone. */
  async gone(socket) {
    this.tellHere(socket)
    if (this.kv.get('room')?.host !== null || this.sockets().length || this.kv.get('empty')) return
    this.kv.put('empty', Date.now())
    await this.ctx.storage.setAlarm(this.due())
  }

  leave(socket, id) {
    const room = this.kv.get('room')
    room.players = room.players.filter((player) => player.id !== id)
    this.kv.put('room', room)
    this.kv.delete(`mine:${id}`)
    this.tell({ t: 'mine', id, data: null }, socket)
    close(socket, 'left')
    return this.gone(socket)
  }

  async alarm() {
    if (!this.kv.get('room')) return
    if (Date.now() >= this.due()) return this.end()
    await this.ctx.storage.setAlarm(this.due())
  }

  due() {
    const empty = this.kv.get('empty'), { opened, days, players } = this.kv.get('room'), long = days && players.length > 0
    return Math.min(this.kv.get('used') + (long ? this.limits.daysUnusedFor : this.limits.unusedFor), opened + (long ? this.limits.daysOpenFor : this.limits.openFor), empty ? empty + this.limits.emptyFor : Infinity)
  }

  /** Saved about once a minute, not on every message, because the free plan counts writes. */
  used() {
    if (Date.now() - this.kv.get('used') > this.limits.unusedFor / 60) this.kv.put('used', Date.now())
  }

  async end() {
    const { code } = this.kv.get('room')
    await this.clear()
    await this.env.LOBBY.getByName('lobby').close(code)
  }

  async clear() {
    for (const socket of this.sockets()) close(socket, 'ended')
    await this.ctx.storage.deleteAlarm()
    await this.ctx.storage.deleteAll()
  }

  tooFast(socket) {
    const now = Date.now()
    const recent = (this.sent.get(socket) ?? []).filter((time) => now - time < 1000)
    this.sent.set(socket, [...recent, now])
    return recent.length >= this.limits.messagesPerSecond
  }

  sockets() {
    return this.ctx.getWebSockets().filter((socket) => socket.readyState === OPEN)
  }

  here() {
    const devices = this.sockets().map((socket) => socket.deserializeAttachment())
    const ids = (role) => devices.filter((device) => device.role === role).map((device) => device.id)
    return { host: ids('host').length > 0, stages: ids('stage').length, players: ids('player') }
  }

  tellHere(except) {
    this.tell({ t: 'here', here: this.here() }, except)
  }

  tell(message, except, role) {
    for (const socket of this.sockets()) {
      if (socket !== except && (!role || socket.deserializeAttachment().role === role)) this.send(socket, message)
    }
  }

  send(socket, message) {
    socket.send(JSON.stringify(message))
  }
}
