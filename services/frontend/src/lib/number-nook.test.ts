import { readFileSync } from 'node:fs'

type Step = { rank: number; place?: [number, number]; cut?: [number, number][] }
type Puzzle = { grid: number[]; solution: number[] }

// The engine is the page's first inline script.
const html = readFileSync('public/number-nook/index.html', 'utf8')
const engine = /const Sudoku = [\s\S]*?\n}\)\(\);/.exec(html)![0]
const Sudoku = window.eval(`(() => { ${engine} return Sudoku })()`)

describe('Number Nook puzzles', () => {
  it.each([['easy', [1]], ['medium', [2, 3]], ['hard', [4]], ['expert', [5]]])('makes %s puzzles with one solution that sound steps reach', (level, ranks) => {
    for (let n = 0; n < 10; n++) {
      const { grid, solution }: Puzzle = Sudoku.make(`test-${n}`, level)
      expect(Sudoku.solve(grid, 2)).toEqual([solution])
      expect(ranks).toContain(Sudoku.grade(grid))
      const g = [...grid], cand: number[] = Sudoku.candidates(g)
      while (g.includes(0)) {
        const step: Step = Sudoku.step(g, cand)
        if (step.place) {
          const [i, d] = step.place
          expect(d).toBe(solution[i])
          g[i] = d; cand[i] = 0
          for (const peer of Sudoku.PEERS[i]) cand[peer] &= ~Sudoku.bit(d)
        } else for (const [i, d] of step.cut!) {
          expect(d).not.toBe(solution[i])
          cand[i] &= ~Sudoku.bit(d)
        }
      }
    }
  })

  // A change here gives players who have not opened a day's puzzle a different one from those who have.
  it('keeps the daily puzzle of a given day', () => {
    expect(Sudoku.make('2026-12-28', 'medium').grid.join('')).toBe('091300200000001006302009800030060004050040010600090030006700109500900000009004520')
  })
})

describe('Number Nook play', () => {
  type Game = { grid: number[]; solution: number[]; vals: number[]; ms: number; checks: number; done: boolean }
  type Page = { game: () => Game; press: (square: number, digit: number) => void; check: () => void; keep: () => void; auto: () => void; linked: () => object | null }

  function open(address = '#daily'): Page {
    history.replaceState(null, '', '/number-nook/' + address)
    document.body.innerHTML = /<body>([\s\S]*?)<script>/.exec(html)![1]
    const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]).join('\n')
    for (const file of ['theme', 'menu', 'results']) window.eval(readFileSync(`public/${file}.js`, 'utf8'))
    return window.eval(`(() => { ${scripts}
      return { game: () => G, press(i, d) { sel = i; press(d, false) }, check: () => ACTS.check(), keep, auto: () => $('optAuto').click(), linked } })()`)
  }
  const empty = (g: Game) => g.grid.flatMap((v, i) => (v ? [] : [i]))
  /** A wrong number that clashes with nothing printed. */
  const slip = (g: Game, i: number) => [1, 2, 3, 4, 5, 6, 7, 8, 9].find((d) => d !== g.solution[i] && !Sudoku.PEERS[i].some((p: number) => g.grid[p] === d))
  const slips = (g: Game) => empty(g).filter((i) => slip(g, i))

  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers({ now: new Date(2026, 11, 28, 12) })
    window.matchMedia = (() => ({ matches: false, addEventListener() {} })) as never
    Element.prototype.getAnimations = () => []
    Element.prototype.scrollIntoView = () => {}
  })
  afterEach(() => { vi.useRealTimers() })

  it('keeps the time of a daily nobody has filled anything in on', () => {
    const page = open()
    page.game().ms = 90_000
    page.keep()
    expect(open().game().ms).toBe(90_000)
  })

  it('counts the strikes on a full grid as a check', () => {
    const page = open(), g = page.game(), wrong = slips(g)[0], last = empty(g).findLast((i) => i !== wrong && !Sudoku.PEERS[i].includes(wrong))!
    page.press(wrong, slip(g, wrong)!)
    for (const i of empty(g)) if (i !== wrong && i !== last) page.press(i, g.solution[i])
    expect(g.checks).toBe(0)
    page.press(last, g.solution[last])
    expect(g.checks).toBe(1)
    page.press(wrong, g.solution[wrong])
    expect(g).toMatchObject({ done: true, checks: 1 })
  })

  it('counts each mistake struck out during play once, and right numbers not at all', () => {
    const page = open(), g = page.game(), [a, b] = slips(g), right = empty(g).find((i) => i !== a && i !== b)!
    page.auto()
    page.press(right, g.solution[right])
    expect(g.checks).toBe(0)
    page.press(a, slip(g, a)!)
    page.press(a, slip(g, a)!) // takes it out again
    page.press(a, slip(g, a)!)
    expect(g.checks).toBe(1)
    page.press(b, slip(g, b)!)
    expect(g.checks).toBe(2)
  })

  it('does not count a check with nothing to check', () => {
    const page = open()
    page.check()
    expect(page.game().checks).toBe(0)
  })

  it('takes up what another tab did, so that a win stays as it was', () => {
    const page = open(), g = page.game(), win = { '2026-12-28-medium': { ms: 5000, help: 0, on: '2026-12-28' } }
    localStorage.setItem('games_sudoku_wins', JSON.stringify(win))
    localStorage.setItem('games_sudoku_g_2026-12-28-medium', JSON.stringify({ ...g, vals: g.solution, ms: 5000, done: true }))
    window.dispatchEvent(new StorageEvent('storage', { key: 'games_sudoku_g_2026-12-28-medium' }))
    expect(page.game()).toMatchObject({ done: true, ms: 5000 })
    page.keep()
    expect(JSON.parse(localStorage.getItem('games_sudoku_wins')!)).toEqual(win)
    expect(open().game().done).toBe(true)
  })

  it('fills a number in once while its key is held down', () => {
    const page = open(), g = page.game(), before = g.vals.filter(Boolean).length
    for (const repeat of [false, true]) document.dispatchEvent(new KeyboardEvent('keydown', { key: '5', code: 'Digit5', repeat, bubbles: true }))
    expect(page.game().vals.filter(Boolean).length).toBe(before + 1)
  })

  it('refuses a link to a puzzle that is nearly solved', () => {
    const { grid, solution }: Puzzle = Sudoku.make('link', 'easy')
    const link = (g: number[]) => open('?p=' + g.join('').replace(/0{1,26}/g, (z) => String.fromCharCode(96 + z.length)) + '#solo').linked()
    expect(link(grid)).toMatchObject({ level: 'easy' })
    expect(link([0, ...solution.slice(1)])).toBeNull()
  })
})
