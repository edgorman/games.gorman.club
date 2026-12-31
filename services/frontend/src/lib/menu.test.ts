import { readFileSync } from 'node:fs'

type Seen = { mode: string; fresh: boolean; day?: string }
// The page script puts Menu on window, as it does for the games.
const load = () => {
  window.eval(readFileSync('public/menu.js', 'utf8'))
  return window.eval('Menu')
}
const button = (text: string) => [...document.querySelectorAll('button')].find((b) => b.textContent === text)!

function open(hash = '', resume = false, more = {}, calendar?: object) {
  history.replaceState(null, '', '/' + hash)
  document.documentElement.className = ''
  document.body.innerHTML = '<header><a href="/" aria-label="All games"></a></header><main></main>'
  const Menu = load()
  const seen: Seen[] = []
  let level = 'easy'
  Menu.page({
    view: () => ({
      title: 'A <b>title</b>', text: 'Text', daily: 'Today', solo: `One ${level} game`, resume,
      sets: [{ name: 'level', title: 'Level', value: level, choices: [['easy', 'Easy'], ['hard', 'Hard']] }], ...more,
    }),
    choose: (_: string, value: string) => { level = value },
    play: (mode: string, fresh: boolean, day?: string) => { seen.push({ mode, fresh, ...(day && { day }) }) },
    ...(calendar && { calendar }),
  })
  return { Menu, seen }
}

describe('menu', () => {
  it('shows Multiplayer but does not let anyone press it', () => {
    const { Menu, seen } = open()
    expect(button('Multiplayer').disabled).toBe(true)
    button('Multiplayer').click()
    expect(seen).toEqual([])
    expect(Menu.open()).toBe(true)
  })

  it('lets a game with multiplayer be played with others, afresh from the second button', () => {
    const { seen } = open('', false, { multiplayer: 'With others', another: 'Find another round' })
    button('Multiplayer').click()
    expect(location.hash).toBe('#multiplayer')
    expect(open('', false, { multiplayer: 'With others', another: 'Find another round' }).seen).toEqual([])
    button('Find another round').click()
    expect(seen).toEqual([{ mode: 'multiplayer', fresh: false }])
  })

  it('shows the leaderboard as coming soon, between Daily and the archive', () => {
    open('', false, { leaderboard: true, multiplayer: false }, { first: '2026-12-27', key: [], streak: () => 0, mark: () => '' })
    expect(button('Leaderboard').disabled).toBe(true)
    expect([...document.querySelector('.gm-part')!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Daily', 'Leaderboard', 'Archive'])
    expect(button('Multiplayer')).toBeUndefined()
  })

  describe('where the site has leaderboards', () => {
    const started: string[] = []
    beforeEach(() => {
      started.length = 0
      Object.assign(window, { Leaderboard: { on: () => true, start: (_: string, date: string) => started.push(date) } })
    })
    afterEach(() => { delete (window as { Leaderboard?: unknown }).Leaderboard })

    it('gives every game with a daily a Leaderboard button', () => {
      open()
      expect(button('Leaderboard').disabled).toBe(false)
      open('', false, { daily: undefined })
      expect(button('Leaderboard')).toBeUndefined()
    })

    it("says when today's daily is begun, and not for solo", () => {
      const { Menu } = open()
      button('Solo').click()
      expect(started).toEqual([])
      open()
      button('Daily').click()
      expect(started).toEqual([Menu.today()])
    })
  })

  describe('calendar', () => {
    const calendar = { first: '2026-12-27', key: [['won', 'Won on the day'], ['late', 'Won later']], streak: () => 2, mark: (day: string) => ({ '2026-12-30': 'won', '2027-01-01': 'late' })[day] }
    const label = (text: string) => document.querySelector<HTMLButtonElement>(`dialog [aria-label="${text}"]`)!
    beforeEach(() => {
      vi.useFakeTimers({ now: new Date(2027, 0, 2, 12) })
      HTMLDialogElement.prototype.showModal = function () { this.open = true }
      HTMLDialogElement.prototype.close = function () { this.open = false }
    })
    afterEach(() => { vi.useRealTimers() })

    it('sits under Daily, in the games that have one', () => {
      open('', false, {}, calendar)
      expect([...document.querySelector('.gm-part')!.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Daily', 'Archive'])
      open()
      expect(button('Archive')).toBeUndefined()
    })

    it('marks the days played, and offers no day before the first or after today', () => {
      open('', false, {}, calendar)
      button('Archive').click()
      expect(document.querySelector('dialog')!.textContent).toContain('Your streak is 2 days.')
      expect(label('1 January, won later').className).toBe('late')
      expect(label('2 January, today').disabled).toBe(false)
      expect(label('3 January').disabled).toBe(true)
      expect(label('Month after').disabled).toBe(true)
      label('Month before').click()
      expect(label('30 December, won on the day').className).toBe('won')
      expect(label('26 December').disabled).toBe(true)
      expect(label('27 December').disabled).toBe(false)
      expect(label('Month before').disabled).toBe(true)
    })

    it('plays the day picked, from the menu and again while playing', () => {
      const { Menu, seen } = open('', false, {}, calendar)
      button('Archive').click()
      label('1 January, won later').click()
      expect(location.hash).toBe('#daily')
      expect(document.querySelector('dialog')!.open).toBe(false)
      Menu.days()
      label('2 January, today').click()
      expect(seen).toEqual([{ mode: 'daily', fresh: false, day: '2027-01-01' }, { mode: 'daily', fresh: false, day: '2027-01-02' }])
    })
  })

  it('stays at the menu when the address asks for a multiplayer that is not there', () => {
    const { Menu, seen } = open('#multiplayer')
    expect(seen).toEqual([])
    expect(Menu.open()).toBe(true)
  })

  it('stays at the menu when the address asks for a daily that is not there', () => {
    const { Menu, seen } = open('#daily', false, { daily: undefined })
    expect(seen).toEqual([])
    expect(Menu.open()).toBe(true)
  })

  it('notes a finished daily for the hub, and keeps the other games\' dates', () => {
    localStorage.setItem('games_dailies_done', '{"chess":"2020-01-01"}')
    open()
    expect(localStorage.getItem('games_dailies_done')).toBe('{"chess":"2020-01-01"}')
    const { Menu } = open('', false, { done: true })
    expect(JSON.parse(localStorage.getItem('games_dailies_done')!)).toEqual({ chess: '2020-01-01', [location.pathname.split('/')[1]]: Menu.today() })
  })

  it('starts a new solo game, or goes on with the last one', () => {
    const { Menu, seen } = open('', true)
    button('New solo').click()
    expect(location.hash).toBe('#solo')
    expect(Menu.open()).toBe(false)
    expect(document.querySelector('header a')!.getAttribute('aria-label')).toBe('Back to the menu')
    expect(seen).toEqual([{ mode: 'solo', fresh: true }])
    const again = open('', true)
    button('Carry on').click()
    expect(again.seen).toEqual([{ mode: 'solo', fresh: false }])
  })

  it('goes straight to the game when the address says so, as after a reload', () => {
    expect(open('#daily').seen).toEqual([{ mode: 'daily', fresh: false }])
  })

  it('redraws with the choice that was made', () => {
    open()
    button('Hard').click()
    expect(button('Hard').getAttribute('aria-pressed')).toBe('true')
    expect(document.body.textContent).toContain('One hard game')
    expect(document.querySelector('h1')!.textContent).toBe('A <b>title</b>')
  })

  it('puts the daily first, then solo with its choices, then multiplayer, then choices for every mode', () => {
    const common = { name: 'hand', title: 'Hand', common: true, value: 'left', choices: [['left', 'Left']] }
    const solo = { name: 'level', title: 'Level', value: 'easy', choices: [['easy', 'Easy']] }
    open('', false, { multiplayer: 'With others', sets: [common, solo] })
    expect([...document.querySelectorAll('.gm-part')].map((part) => [...part.querySelectorAll('button')].map((b) => b.textContent))).toEqual([['Daily'], ['Solo', 'Easy'], ['Multiplayer'], ['Left']])
  })

  it('keeps key presses from the game behind it, apart from help and light or dark', () => {
    open()
    const heard: string[] = []
    const listen = (e: KeyboardEvent) => heard.push(e.key)
    addEventListener('keydown', listen)
    for (const key of ['Enter', 'a', '?', 'l']) document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
    removeEventListener('keydown', listen)
    expect(heard).toEqual(['?', 'l'])
  })

  it('gives the same numbers for the same day, and carries on from a saved place', () => {
    const Menu = load()
    const take = (day: string, at = { n: 0 }, count = 6) => { const next: () => number = Menu.random(day, at); return Array.from({ length: count }, next) }
    const all = take('2026-12-28')
    expect(take('2026-12-28')).toEqual(all)
    expect(take('2026-12-29')).not.toEqual(all)
    expect(take('2026-12-28', { n: 4 }, 2)).toEqual(all.slice(4))
    expect(all.every((n) => n >= 0 && n < 1)).toBe(true)
  })
})
