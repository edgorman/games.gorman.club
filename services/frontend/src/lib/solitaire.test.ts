import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const html = readFileSync('public/solitaire/index.html', 'utf8')
const NS = 'games_solitaire_'
const TODAY = '2026-12-29'

type Game = { draw: number; seconds: number; moves: number; daily?: string; counted?: boolean }
type Page = {
  Klondike: { onkey: (e: object) => unknown; play: (mode: string, anew?: boolean) => void; tick: () => void; save: () => void; saved: () => boolean }
  nearlyWon: (over?: object) => Game
}

const saved = (key: string) => JSON.parse(localStorage.getItem(NS + key)!)
const store = (key: string, value: unknown) => localStorage.setItem(NS + key, JSON.stringify(value))
const game = (kind: string): Game => saved('klondike_' + kind).s
const toast = () => document.getElementById('toast')!
const banner = () => document.getElementById('banner')!

/** The page itself, at an address. Every call is one more tab on the same storage. */
function open(address = ''): Page {
  history.replaceState(null, '', '/solitaire/' + address)
  document.body.innerHTML = /<body>([\s\S]*?)<script>/.exec(html)![1]
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n')
  for (const file of ['theme', 'menu', 'results', 'solitaire/record']) window.eval(readFileSync(`public/${file}.js`, 'utf8'))
  return window.eval(`(() => { ${scripts}
    const K = Engines.klondike
    return { Klondike, nearlyWon(over) { // one move from the end
      for (let seed = 1; ; seed++) {
        let s = K.deal(seed, 1); const line = K.solve(s, Infinity, 12, seed); if (!line) continue
        for (const [, move] of line.slice(0, -1)) s = K.apply(s, move)
        return { ...s, seconds: 100, counted: true, ...over }
      }
    } } })()`)
}
const press = (page: Page, key: string, repeat = false, target: Element = document.body) => page.Klondike.onkey({ key, repeat, target })

describe('Ace in the Browser play', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ now: new Date(`${TODAY}T12:00`) })
    window.matchMedia = (() => ({ matches: true, addEventListener() {} })) as never
  })
  afterEach(() => { vi.useRealTimers() })

  it('counts a win once, whatever is pressed afterwards', () => {
    store('klondike_state', { s: open().nearlyWon(), hist: [] })
    const page = open('#solo')
    press(page, 'a')
    vi.advanceTimersByTime(1000)
    expect(saved('record').draw1.won).toBe(1)
    const king = document.querySelector('.card[data-c="12"]')!
    press(page, 'Enter', false, king)
    press(page, 'Enter', false, king)
    expect(saved('record').draw1).toMatchObject({ won: 1, streak: 1 })
  })

  it('takes up what another tab did', () => {
    const page = open('#daily')
    press(page, 'd')
    const other = { ...saved('klondike_daily'), s: { ...game('daily'), seconds: 300 } }
    const record = { ...saved('record'), draw1: { ...saved('record').draw1, won: 7 } }
    store('klondike_daily', other)
    store('record', record)
    for (const key of ['klondike_daily', 'record']) window.dispatchEvent(new StorageEvent('storage', { key: NS + key }))
    press(page, 'd')
    expect(game('daily')).toMatchObject({ seconds: 300, moves: 2 })
    store('record', { ...record, draw1: { ...record.draw1, won: 8 } })
    window.dispatchEvent(new StorageEvent('storage', { key: NS + 'record' }))
    page.Klondike.play('solo', true)
    press(page, 'd')
    expect(saved('record').draw1.won).toBe(8)
  })

  it("never saves an old daily over today's", () => {
    const page = open('#daily')
    vi.setSystemTime(new Date('2026-12-30T09:00'))
    store('klondike_daily', { s: { ...game('daily'), daily: '2026-12-30', moves: 9 }, hist: [] })
    page.Klondike.save()
    expect(game('daily')).toMatchObject({ daily: '2026-12-30', moves: 9 })
  })

  it('keeps the clock going after every move is undone', () => {
    const page = open('#daily')
    page.Klondike.tick()
    press(page, 'd')
    press(page, 'z')
    page.Klondike.tick()
    page.Klondike.save()
    expect(game('daily')).toMatchObject({ moves: 0, seconds: 1 })
  })

  it('stops the clock while any dialog is open', () => {
    const page = open('#daily'), dialog = document.createElement('dialog')
    press(page, 'd')
    document.body.append(dialog)
    dialog.setAttribute('open', '')
    vi.advanceTimersByTime(5000)
    dialog.remove()
    page.Klondike.save()
    expect(game('daily').seconds).toBe(0)
  })

  it('keeps the seconds when hopping to another game', () => {
    const page = open('#daily')
    press(page, 'd')
    for (let i = 0; i < 4; i++) page.Klondike.tick()
    page.Klondike.play('solo')
    expect(game('daily').seconds).toBe(4)
  })

  it('says when a daily was finished too late, and calls it no best', () => {
    store('klondike_daily', { s: open().nearlyWon({ daily: TODAY }), hist: [] })
    const page = open('#daily')
    vi.setSystemTime(new Date('2026-12-30T00:01'))
    press(page, 'a')
    vi.advanceTimersByTime(1000)
    expect(banner().textContent).toContain('You won!')
    expect(banner().textContent).toContain('after midnight')
  })

  it('draws once while the key is held down', () => {
    const page = open('#solo')
    for (const repeat of [false, true, true]) press(page, ' ', repeat)
    page.Klondike.save()
    expect(game('state').moves).toBe(1)
  })

  it('offers a restarted deal again, because leaving it still costs the streak', () => {
    const page = open('#solo')
    press(page, 'd')
    press(page, 'r')
    expect(game('state')).toMatchObject({ moves: 0, counted: true })
    expect(page.Klondike.saved()).toBe(true)
  })

  it('carries on the waiting solo game from the daily, and deals only when there is none', () => {
    const page = open('#daily'), label = () => document.getElementById('kNew')!.textContent
    expect(label()).toContain('Play solo')
    press(page, 'n')
    expect(label()).toContain('New deal')
    press(page, 'd')
    const waiting = saved('klondike_state').s
    page.Klondike.play('daily')
    press(page, 'n')
    expect(saved('klondike_state').s).toEqual(waiting)
    expect(saved('record').draw1.played).toBe(1)
  })

  it('forgets the picked column once a hint is shown', () => {
    const page = open('#solo')
    press(page, '3')
    press(page, 'h')
    press(page, '3')
    expect(document.querySelectorAll('.card.sel').length).toBe(1)
  })

  it('goes back to the number of cards drawn before too', () => {
    const page = open('#solo')
    press(page, 'd')
    document.querySelector<HTMLElement>('[data-draw="3"]')!.click()
    toast().querySelector('button')!.click()
    press(page, 'n')
    expect(game('state').draw).toBe(1)
  })
})
