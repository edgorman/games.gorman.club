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
    this.finding = Promise.resolve()
  }

  /** One at a time, or two players who ask together would each open a round. */
  find(address, game, not) {
    const found = this.finding.then(() => this.match(address, game, not))
    this.finding = found.catch(() => {})
    return found
  }

  async match(address, game, not) {
    const { rooms, rounds } = this.read()
    const open = Object.keys(rounds).filter((code) => code !== not && rounds[code] === game && Date.now() - rooms[code] < this.limits.newcomersFor)
    const playing = await Promise.all(open.map((code) => this.env.ROOM.getByName(code).playing()))
    // The busiest with space. `playing` is -1 for a round that is full or has just closed.
    const most = Math.max(-1, ...playing)
    return most < 0 ? this.open(address, game, { random: true }) : { code: open[playing.indexOf(most)] }
  }

  async open(address, game, { random = false, days = false } = {}) {
    const { rooms, recent, rounds, long } = this.read()
    if (Object.keys(rooms).filter((code) => !!long[code] === days).length >= (days ? this.limits.daysRooms : this.limits.rooms)) return { refused: 'busy' }
    const times = recent[address] ?? []
    if (times.length >= this.limits.roomsPerHour) return { refused: 'too-many' }

    let code
    do code = Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => LETTERS[n % LETTERS.length]).join('')
    while (rooms[code])
    // Saved before the first await, so two requests can't both take the last place.
    this.save({ ...rooms, [code]: Date.now() }, { ...recent, [address]: [...times, Date.now()] }, random ? { ...rounds, [code]: game } : rounds, days ? { ...long, [code]: true } : long)
    const key = random ? null : crypto.randomUUID()
    try {
      await this.env.ROOM.getByName(code).open(code, game, key, days)
    } catch (error) {
      this.close(code)
      throw error
    }
    return random ? { code } : { code, key }
  }

  close(code) {
    const { rooms, recent, rounds, long } = this.read()
    delete rooms[code]
    delete rounds[code]
    delete long[code]
    this.save(rooms, recent, rounds, long)
  }

  alarm() {
    const { rooms, recent, rounds, long } = this.read()
    this.save(rooms, recent, rounds, long)
  }

  /** Leaves out what has expired: addresses after an hour, and any room that never reported closing. */
  read() {
    const now = Date.now()
    const { rooms = {}, recent = {}, rounds = {}, long = {} } = this.kv.get('lobby') ?? {}
    const stillOpen = Object.entries(rooms).filter(([code, opened]) => now - opened < (long[code] ? this.limits.daysOpenFor : this.limits.openFor) + HOUR)
    const lastHour = Object.entries(recent).map(([address, times]) => [address, times.filter((time) => now - time < HOUR)])
    const open = Object.fromEntries(stillOpen)
    return {
      rooms: open,
      recent: Object.fromEntries(lastHour.filter(([, times]) => times.length)),
      // The random rounds among the rooms, with the game each is for.
      rounds: Object.fromEntries(Object.entries(rounds).filter(([code]) => open[code])),
      // The rooms that may stay open for days.
      long: Object.fromEntries(Object.entries(long).filter(([code]) => open[code])),
    }
  }

  save(rooms, recent, rounds, long) {
    this.kv.put('lobby', { rooms, recent, rounds, long })
    // So that nobody's address is kept for longer than it is needed.
    if (Object.keys(rooms).length || Object.keys(recent).length) this.ctx.storage.setAlarm(Date.now() + HOUR)
  }
}
