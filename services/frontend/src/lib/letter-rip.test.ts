import { readFileSync } from 'node:fs'

const html = readFileSync('public/letter-rip/index.html', 'utf8')
const [words, game] = [...html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].map((m) => m[1])
const DAILY = /const DAILY = '([a-z]+)'/.exec(words)![1].match(/.{5}/g)!
const KEY = 'games_letter_rip_'
const saved = (key: string) => JSON.parse(localStorage.getItem(KEY + key) ?? 'null')
const text = (id: string) => document.getElementById(id)!.textContent
const flip = () => vi.advanceTimersByTimeAsync(600)

function guess(word: string) {
  for (const key of [...word, 'Enter']) dispatchEvent(new KeyboardEvent('keydown', { key, cancelable: true }))
}

function open(time: string) {
  vi.setSystemTime(new Date(time))
  document.body.innerHTML = /<body>([\s\S]*?)<script>/.exec(html)![1]
  history.replaceState(null, '', '/letter-rip/#daily')
  window.eval(`${readFileSync('public/results.js', 'utf8')}\n${readFileSync('public/menu.js', 'utf8')}\n(() => { ${words}\n${game} })()`)
}

describe('Letter Rip', () => {
  let added: Parameters<typeof removeEventListener>[]

  beforeEach(() => {
    vi.useFakeTimers()
    localStorage.clear()
    localStorage.setItem(`${KEY}sound`, 'false')
    vi.stubGlobal('matchMedia', () => ({ matches: true })) // reduced motion: jsdom has no animations
    vi.stubGlobal('siteTheme', { get: () => 'dark', subscribe: () => {} })
    Element.prototype.getAnimations ??= () => []
    added = []
    const add = window.addEventListener.bind(window)
    vi.spyOn(window, 'addEventListener').mockImplementation((...args: Parameters<typeof add>) => {
      added.push(args as (typeof added)[number])
      add(...args)
    })
  })

  afterEach(() => {
    for (const args of added) removeEventListener(...args)
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('keeps the result of a word finished after midnight until the player moves on', async () => {
    open('2026-12-29T23:59:50')
    guess('crane')
    await flip()
    vi.setSystemTime(new Date('2026-12-30T00:01:00'))
    guess(DAILY[1])
    await vi.advanceTimersByTimeAsync(10_000)
    expect(text('when')).toContain('no. 2')
    expect(text('eHead')).toBe('Brilliant!')
    expect(saved('stats')).toMatchObject({ played: 1, streak: 1 })
    document.getElementById('eNext')!.click()
    expect(text('when')).toContain('no. 3')
  })

  it('carries on from guesses made in another tab', async () => {
    open('2026-12-29T10:00:00')
    localStorage.setItem(`${KEY}daily`, JSON.stringify({ id: 1, rows: ['crane', 'moist'], cur: ['', '', '', '', ''], pos: 0, hard: false }))
    dispatchEvent(new StorageEvent('storage', { key: `${KEY}daily` }))
    guess(DAILY[1])
    await flip()
    expect(saved('daily').rows).toEqual(['crane', 'moist', DAILY[1]])
    expect(saved('stats').dist).toEqual([0, 0, 1, 0, 0, 0])
  })

  it('keeps the days another tab finished', async () => {
    open('2026-12-29T10:00:00')
    localStorage.setItem(`${KEY}days`, JSON.stringify({ '2026-12-28': { on: '2026-12-29', won: true } }))
    guess(DAILY[1])
    await flip()
    expect(Object.keys(saved('days')).sort()).toEqual(['2026-12-28', '2026-12-29'])
  })

  it('labels a shared result from the archive', async () => {
    open('2026-12-29T10:00:00')
    const send = vi.fn<(text: string) => Promise<string>>().mockResolvedValue('shared')
    window.eval('Results').send = send
    const share = async (word: string) => {
      guess(word)
      await vi.advanceTimersByTimeAsync(2000)
      document.getElementById('eCopy')!.click()
      return send.mock.lastCall![0].split('\n')[0]
    }
    expect(await share(DAILY[1])).toBe('Letter Rip no. 2 1/6')
    location.hash = ''
    await vi.advanceTimersByTimeAsync(50)
    const button = (label: string) => [...document.querySelectorAll('button')].find((b) => (b.ariaLabel ?? b.textContent)!.startsWith(label))!
    HTMLDialogElement.prototype.showModal ??= () => {}
    HTMLDialogElement.prototype.close ??= () => {}
    button('Archive').click()
    button('28 December').click()
    expect(await share(DAILY[0])).toBe('Letter Rip no. 1 (archive) 1/6')
  })

  it('types a letter once when taps follow each other quickly', () => {
    open('2026-12-29T10:00:00')
    const key = (letter: string) => document.querySelector(`[data-k=${letter}]`)!
    const touch = (letter: string, type: string) => key(letter).dispatchEvent(Object.assign(new Event(type, { bubbles: true, cancelable: true }), { pointerId: 1, button: 0 }))
    for (const letter of 'sla') {
      touch(letter, 'pointerdown')
      vi.advanceTimersByTime(90)
      touch(letter, 'pointerup')
      touch(letter, 'click')
      vi.advanceTimersByTime(15)
    }
    expect(saved('daily').cur.join('')).toBe('sla')
  })
})
