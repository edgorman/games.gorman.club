import { DurableObject } from 'cloudflare:workers'
import { limits } from './limits.js'

const HOUR = 3_600_000
// No vowels, so no words, and nothing that looks like another letter or a number.
const LETTERS = 'BCDFGHJKLMNPQRSTVWXZ'

/** The one object that hands out room codes, which is what makes the cap on open rooms exact. */
export class Lobby extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    this.kv = ctx.storage.kv
    this.limits = limits(env)
  }

  async open(address, game) {
    const { rooms, recent } = this.read()
    if (Object.keys(rooms).length >= this.limits.rooms) return { refused: 'busy' }
    const times = recent[address] ?? []
    if (times.length >= this.limits.roomsPerHour) return { refused: 'too-many' }

    let code
    do code = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('')
    while (rooms[code])
    // Saved before the first await, so two requests can't both take the last place.
    this.save({ ...rooms, [code]: Date.now() }, { ...recent, [address]: [...times, Date.now()] })
    const key = crypto.randomUUID()
    try {
      await this.env.ROOM.getByName(code).open(code, game, key)
    } catch (error) {
      this.close(code)
      throw error
    }
    return { code, key }
  }

  close(code) {
    const { rooms, recent } = this.read()
    delete rooms[code]
    this.save(rooms, recent)
  }

  alarm() {
    const { rooms, recent } = this.read()
    this.save(rooms, recent)
  }

  /** Leaves out what has expired: addresses after an hour, and any room that never reported closing. */
  read() {
    const now = Date.now()
    const { rooms = {}, recent = {} } = this.kv.get('lobby') ?? {}
    const stillOpen = Object.entries(rooms).filter(([, opened]) => now - opened < this.limits.openFor + HOUR)
    const lastHour = Object.entries(recent).map(([address, times]) => [address, times.filter((time) => now - time < HOUR)])
    return { rooms: Object.fromEntries(stillOpen), recent: Object.fromEntries(lastHour.filter(([, times]) => times.length)) }
  }

  save(rooms, recent) {
    this.kv.put('lobby', { rooms, recent })
    // So that nobody's address is kept for longer than it is needed.
    if (Object.keys(rooms).length || Object.keys(recent).length) this.ctx.storage.setAlarm(Date.now() + HOUR)
  }
}
