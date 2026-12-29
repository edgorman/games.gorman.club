import { readFileSync } from 'node:fs'
// @ts-expect-error -- no declarations installed
import { JSDOM } from 'jsdom'

type Place = { id: string; name: string; keys: string[] }
type Round = { key: string; map: string; seconds: number; answers: Place[]; others: Place[] }
const load = () => {
  for (const file of ['sets', 'rules']) window.eval(readFileSync(`public/places/${file}.js`, 'utf8'))
  return window.eval('Places')
}
const Places = load()
const keys: string[] = Places.SETS.flatMap(({ id, around }: { id: string; around?: object }) => (around ? Object.keys(around).map((code) => `${id}/${code}`) : [id]))
const rounds: Round[] = keys.map((key) => Places.round(key))

describe('places', () => {
  it('has a map for every round, with a shape and a spot for each answer and no more', () => {
    for (const { key, map, answers } of rounds) {
      const { shapes, points, home } = JSON.parse(readFileSync(`public/places/${map}`, 'utf8'))
      const ids = [...answers.map((place) => place.id), ...(home ? [home] : [])].sort()
      expect(Object.keys(shapes).sort(), key).toEqual(ids)
      expect(Object.keys(points).sort(), key).toEqual(ids)
    }
  })

  it('never lets one name mean two answers', () => {
    for (const { key, answers } of rounds) {
      const all = answers.flatMap((place) => place.keys)
      expect(new Set(all).size, key).toBe(all.length)
      expect(all.every(Boolean), key).toBe(true)
    }
  })

  it('accepts every name as it is shown', () => {
    for (const round of rounds) for (const place of round.answers) expect(Places.entered(round, place.name, []).found?.id, `${round.key} ${place.name}`).toBe(place.id)
  })

  it('has the right number of each', () => {
    expect(rounds.filter((round) => !round.key.includes('/')).map((round) => [round.key, round.answers.length])).toEqual([['us-states', 50], ['europe', 46], ['english-counties', 48], ['tectonic-plates', 16], ['capitals', 197], ['rivers', 51]])
  })

  it('agrees about every border from both sides', () => {
    const around: Record<string, string> = Places.SETS.find((set: { around?: object }) => set.around).around
    for (const [code, all] of Object.entries(around)) for (const other of all.split(' ')) if (around[other]) expect(around[other].split(' '), `${code} ${other}`).toContain(code)
  })

  it('takes a capital for a capital, and its country for a slip', () => {
    const capitals = Places.round('capitals'), enter = (text: string) => Places.entered(capitals, text, [])
    expect(enter('Singapoor').found.where).toBe('Singapore')
    expect(enter('Cape Town').found.name).toBe('Pretoria')
    expect(enter('Mexico').other.name).toBe('Mexico')
    expect(Places.typed(capitals, 'kingstown', []).found.where).toBe('Saint Vincent and the Grenadines')
  })

  it('takes a river with or without the word', () => {
    const rivers = Places.round('rivers')
    for (const text of ['nile', 'River Nile', 'the nile river']) expect(Places.typed(rivers, text, []).found.name, text).toBe('Nile')
  })

  it('gives every river a line of at least two points', () => {
    const { lines, shapes } = JSON.parse(readFileSync('public/places/maps/rivers.json', 'utf8'))
    expect(lines).toBe(true)
    for (const [id, all] of Object.entries<number[][]>(shapes)) { expect(all.length, id).toBeGreaterThan(0); for (const line of all) expect(line.length, id).toBeGreaterThanOrEqual(4) }
  })

  it('refuses a round that is not there', () => {
    for (const key of ['', 'nowhere', 'borders', 'borders/XXX', 'borders/toString', 'us-states/FRA', null]) expect(Places.round(key)).toBeNull()
  })

  it('knows a name that has been used, and one that is a real place elsewhere', () => {
    const europe = Places.round('europe')
    expect(Places.entered(europe, 'france', ['FRA']).again.name).toBe('France')
    expect(Places.entered(europe, 'peru', []).other.name).toBe('Peru')
  })

  it('goes through every country before a daily repeats one', () => {
    const seen = Array.from({ length: 59 }, (_, i) => Places.daily(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10)))
    expect(new Set(seen).size).toBe(59)
  })

  it('never takes a real name outside the group for a slip', () => {
    const enter = (key: string, text: string) => Places.entered(Places.round(key), text, []).found?.name
    for (const text of ['Yorkshire', 'West Riding', 'Berwickshire']) expect(enter('english-counties', text), text).toBeUndefined()
    for (const text of ['River Dee', 'River Exe', 'Tiber River', 'River Dniester', 'Volta', 'River Volta']) expect(enter('rivers', text), text).toBeUndefined()
    expect(enter('capitals', 'Port Said')).toBeUndefined()
    expect(enter('english-counties', 'Berkshir')).toBe('Berkshire')
    expect(enter('rivers', 'River Danub')).toBe('Danube')
    expect(enter('rivers', 'Rvier Nile')).toBe('Nile')
  })
})

describe('playing State the Obvious', () => {
  const PREFIX = 'games_places_'
  const page = readFileSync('public/places/index.html', 'utf8').replace(/<script src="\/?([\w/]+)\.js"( data-page)?><\/script>/g, (_, file: string, attribute = '') => {
    // A canvas can't be drawn on here, so the globe does nothing.
    const code = file.endsWith('globe') ? 'window.Globe = () => new Proxy({}, { get: () => () => {} })' : readFileSync(`public/${/^(sets|rules)$/.test(file) ? 'places/' : ''}${file}.js`, 'utf8')
    return `<script${attribute}>${code}</script>`
  })
  const wait = (ms = 30) => new Promise((done) => setTimeout(done, ms))
  const today = new Date()
  const key = (days = 0) => { const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + days); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-') }

  async function open(hash = '#daily', saved: Record<string, unknown> = {}) {
    const { window } = new JSDOM(page, {
      url: 'https://example.com/places/' + hash, runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w: Window & typeof globalThis) {
        w.matchMedia = () => ({ matches: false, addEventListener() {} }) as unknown as MediaQueryList
        w.ResizeObserver = class { observe() {} } as unknown as typeof ResizeObserver
        w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
        w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open') }
        w.fetch = (async (file: string) => ({ ok: true, json: async () => JSON.parse(readFileSync(`public/places/${file}`, 'utf8')) })) as unknown as typeof fetch
        for (const [name, value] of Object.entries(saved)) w.localStorage.setItem(PREFIX + name, JSON.stringify(value))
      },
    })
    await wait()
    const $ = (selector: string) => window.document.querySelector(selector)
    const get = (name: string) => JSON.parse(window.localStorage.getItem(PREFIX + name) ?? 'null')
    const set = (name: string, value: unknown) => {
      window.localStorage.setItem(PREFIX + name, JSON.stringify(value))
      window.dispatchEvent(new window.StorageEvent('storage', { key: PREFIX + name, newValue: JSON.stringify(value) }))
    }
    const type = (text: string) => { for (const letter of text) { $('#answer').value += letter; $('#answer').dispatchEvent(new window.Event('input')) } }
    const giveUp = () => { $('#stop').click(); $('#stop').click() }
    return { window, $, get, set, type, giveUp, begin: () => $('[data-do=begin]').click(), close: () => window.close() }
  }
  const result = (n: number) => ({ key: Places.daily(key()), n, of: 9, left: 0, done: [] })

  it('gives one go at the daily across tabs', async () => {
    const waiting = await open()
    waiting.set('days', { [key()]: result(0) })
    expect(waiting.$('[data-do=begin]')).toBeNull()
    expect(waiting.$('.score')).not.toBeNull()
    waiting.close()

    const missed = await open() // the tab was frozen, and heard nothing
    missed.window.localStorage.setItem(PREFIX + 'days', JSON.stringify({ [key()]: result(0) }))
    missed.begin()
    expect(missed.$('.score')).not.toBeNull()
    missed.close()
  })

  it('keeps what another tab has saved', async () => {
    const game = await open()
    game.window.localStorage.setItem(PREFIX + 'days', JSON.stringify({ [key(-1)]: result(3) }))
    game.window.localStorage.setItem(PREFIX + 'stats', JSON.stringify({ rounds: 7 }))
    game.begin()
    game.giveUp()
    expect(Object.keys(game.get('days'))).toEqual([key(-1), key()])
    expect(game.get('stats').rounds).toBe(8)
    game.close()
  })

  it("does not gain time when the device's clock is set back", async () => {
    const game = await open()
    game.begin()
    const { left } = game.get('run_daily'), now = game.window.Date.now
    game.window.Date.now = () => now() - 3_600_000
    await wait(450)
    game.$('#help').click()
    expect(game.get('run_daily').left).toBeLessThan(left)
    game.close()
  })

  it('counts a daily left until another day as a late one, and keeps its clock', async () => {
    const half = { key: Places.daily(key(-1)), pace: 'Normal', done: [], left: 12_000, over: false, day: key(-1) }
    const game = await open('', { run_daily: half })
    game.window.Menu.days()
    if (!game.$(`[data-day="${key(-1)}"]`)) game.$('[data-step="-1"]').click()
    game.$(`[data-day="${key(-1)}"]`).click()
    await wait()
    expect(game.$('#panel').textContent).toContain('0:12 left')
    game.begin()
    game.giveUp()
    expect(game.get('days')).toBeNull()
    expect(Object.keys(game.get('late'))).toEqual([key(-1)])
    game.close()
  })

  it('plays the same group again after an old round is carried on', async () => {
    const game = await open('#solo', { set: 'europe', pace: 'Quick', run_solo: { key: 'us-states', pace: 'Normal', done: ['texas'], left: 60_000, over: false } })
    game.begin()
    game.giveUp()
    game.$('[data-do=again]').click()
    expect(game.$('#title').textContent).toBe('US states')
    expect(game.$('#clock').textContent).toBe('5:00')
    game.close()
  })

  it('keeps the first letter of the next name after one that could go on', async () => {
    for (const text of ['AfricaNazca', 'AfricanNazca', 'African PlateNazca']) {
      const game = await open('#solo', { set: 'tectonic-plates' })
      game.begin()
      game.type(text)
      expect(game.$('#count').textContent, text).toBe('2/16')
      expect(game.$('#answer').value, text).toBe('')
      game.close()
    }
  })
})
