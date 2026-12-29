import { readFileSync } from 'node:fs'

const html = readFileSync('public/tetris/index.html', 'utf8')
type Game = { s: { count: number; score: number; fallT: number; over: boolean; t: number; seed: string; piece: { y: number } }; step: (ms: number, soft?: boolean) => void }
type Page = { game: () => Game; mode: () => string; act: (name: string) => void; play: () => void; lose: (score: number) => void; race: () => void }

/** One tab. Each call is another one, with the same storage. */
function open(address = '#daily'): Page {
  history.replaceState(null, '', '/tetris/' + address)
  document.body.innerHTML = /<body>([\s\S]*?)<script>/.exec(html)![1]
  const script = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n')
  const files = ['theme', 'menu', 'results', 'room', 'party', 'tetris/engine'].map((f) => readFileSync(`public/${f}.js`, 'utf8')).join('\n')
  return window.eval(`(() => { ${files}\n${script}
    return { game: () => game, mode: () => mode, act: (name) => ({ pause, resume, start, playSolo, drop: () => press('drop') })[name](),
      play() { mode = 'play' },
      lose(score) { game.s.score = score; while (!game.s.over) { game.drop(); game.step(300) } game.s.score = score; flush() },
      race() {
        race = true; daily = false; game = new Game(); Object.assign(game.s, { seed: 'x', junk: [], taken: {}, sent: {}, t: 0, tally: { clears: [0, 0, 0, 0], combo: 0 } })
        mode = 'play'; lastAt = Date.now()
      } } })()`)
}
const kept = (name: string) => JSON.parse(localStorage.getItem('games_tetris_' + name) ?? 'null')

describe('Block and Roll', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ now: new Date(2026, 11, 28, 12) })
    vi.stubGlobal('requestAnimationFrame', () => 0) // as in a hidden tab
    window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never
    Element.prototype.getAnimations = () => []
    Element.prototype.animate = (() => {}) as never
    const canvas = new Proxy({}, { get: () => () => ({ addColorStop() {} }), set: () => true })
    HTMLCanvasElement.prototype.getContext = (() => canvas) as never
  })
  afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals() })

  it('falls one row at a time when down is pressed late in a slow fall', () => {
    const page = open('#solo'), game = page.game(), y = game.s.piece.y
    game.step(700)
    game.step(16, true)
    expect(game.s.piece.y - y).toBe(1)
  })

  it('saves a daily at every piece, so that closing the tab by force does not start it again', () => {
    const page = open()
    for (let i = 0; i < 4; i++) page.act('drop')
    expect(kept('run_daily').count).toBe(5)
    expect(open().game().s.count).toBe(5)
  })

  it('goes on from where another tab left the daily', () => {
    const first = open()
    first.act('pause')
    const second = open()
    second.play()
    for (let i = 0; i < 4; i++) second.act('drop')
    second.act('pause')
    first.act('resume')
    expect(first.game().s.count).toBe(5)
  })

  it('gives one go at the daily, however many tabs have it', () => {
    const first = open()
    first.act('pause')
    const second = open()
    second.play()
    second.lose(100)
    first.act('resume')
    expect(first.mode()).toBe('over')
    expect(first.game().s.score).toBe(100)
    expect(kept('days')).toEqual({ '2026-12-28': 100 })
  })

  it("keeps today's daily finished when yesterday's ends after it", () => {
    const yesterday = open()
    yesterday.act('pause')
    vi.setSystemTime(new Date(2026, 11, 29, 0, 5))
    open().lose(100)
    yesterday.act('resume')
    yesterday.play()
    yesterday.lose(50)
    expect(kept('days')).toEqual({ '2026-12-28': 50, '2026-12-29': 100 })
    expect(kept('daily_done').day).toBe('2026-12-29')
  })

  it('keeps the result of a solo game that another tab still had open', () => {
    const first = open('#solo')
    first.act('pause')
    const second = open('#solo')
    second.play()
    second.lose(100)
    first.act('start')
    expect(kept('stats')).toMatchObject({ games: 1, total: 100 })
  })

  it('runs a race on in a hidden tab, so hiding is not a pause', () => {
    const page = open('#solo')
    page.race()
    vi.advanceTimersByTime(10_000)
    expect(page.game().s.t).toBeGreaterThan(8000)
  })
})
