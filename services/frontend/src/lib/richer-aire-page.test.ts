import { readFileSync } from 'node:fs'

const html = readFileSync('public/millionaire/index.html', 'utf8')
const KEY = 'games_millionaire_'
const saved = (name: string) => JSON.parse(localStorage.getItem(KEY + name) ?? 'null')
const press = (key: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }))
const click = (selector: string) => document.querySelector<HTMLElement>(selector)!.click()

let closing: AbortController

// The page's own scripts, as a tab that opens at this address. jsdom has no dialogs and no rooms.
function open(hash: string) {
  history.replaceState(null, '', '/millionaire/' + hash)
  document.body.innerHTML = /<body>([\s\S]*)<\/body>/.exec(html)![1].replace(/<script>[\s\S]*?<\/script>/g, '')
  Object.assign(HTMLDialogElement.prototype, { showModal() {}, close() {} })
  const scripts = ['menu.js', 'results.js'].map((file) => readFileSync('public/' + file, 'utf8'))
  const own = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, code]) => code)
  window.eval(`(() => {
    const siteTheme = { get: () => 'dark', subscribe() {}, toggle() {} }
    ${scripts.join('\n')}
    window.Party = Object.assign(() => ({ close() {} }), { cast: () => ({ close() {}, players: [], screens: 0 }) })
    ${own.join('\n')}
  })()`)
}

const answer = (slot: string, right: boolean) => press('1234'[(saved(slot).q.answer + (right ? 0 : 1)) % 4])

describe('a Slightly Richer-aire game on the page', () => {
  beforeEach(() => {
    localStorage.clear()
    closing = new AbortController()
    for (const target of [window, document]) {
      const add = target.addEventListener.bind(target)
      vi.spyOn(target, 'addEventListener').mockImplementation((type: string, heard: unknown, how: unknown) =>
        add(type, heard as EventListener, { capture: how === true, signal: closing.signal }))
    }
    vi.useFakeTimers()
  })
  afterEach(() => {
    closing.abort()
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('counts a loss when the player starts again without opening the result', () => {
    open('#solo')
    press(' ')
    answer('solo', false)
    press(' ')
    vi.advanceTimersByTime(2000)
    expect(saved('solo').phase).toBe('revealed')
    click('#bhome')
    window.dispatchEvent(new Event('hashchange'))
    click('[data-menu-mode=solo]')
    window.dispatchEvent(new Event('hashchange'))
    expect(saved('solo').phase).toBe('ladder')
    expect(saved('solo_stats')).toMatchObject({ played: 1, right: 0 })
  })

  it('does not let a second tab take back an answer to the daily', () => {
    open('#daily')
    press(' ')
    const lost = { ...saved('daily'), phase: 'over', result: { type: 'lost', amount: 0, text: '£0', answerShown: true } }
    localStorage.setItem(KEY + 'daily', JSON.stringify(lost))
    answer('daily', true)
    press(' ')
    expect(saved('daily').phase).toBe('over')
    expect(document.querySelector('.arena')!.textContent).toContain('go home with')
  })

  it('gives the same lifeline result in the daily after a reload', () => {
    open('#daily')
    const votes = [false, true].map((reload) => {
      localStorage.clear()
      window.dispatchEvent(new Event('hashchange'))
      press(' ')
      if (reload) window.dispatchEvent(new Event('hashchange'))
      press('6')
      return saved('daily').panel.votes
    })
    expect(votes[1]).toEqual(votes[0])
  })

  it('returns to the same day when a game from the archive is reloaded', () => {
    vi.setSystemTime(new Date(2026, 11, 29, 12))
    open('')
    click('[data-menu-mode=days]')
    click('[data-day="2026-12-05"]')
    window.dispatchEvent(new Event('hashchange'))
    press(' ')
    const { text } = saved('late_game').q
    window.dispatchEvent(new Event('hashchange'))
    expect(saved('late_game').q.text).toBe(text)
    expect(saved('daily')).toBeNull()
  })
})
