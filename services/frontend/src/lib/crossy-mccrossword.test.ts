import { readFileSync } from 'node:fs'
// @ts-expect-error -- no declarations installed
import { JSDOM } from 'jsdom'

interface Puzzle { n: number; solution: string[]; words: { cells: number[]; clue: string }[] }
interface Bank { word: string; clues: string[] }
interface Engine {
  FROM: string
  dayNumber(key: string): number
  parseBank(text: string): Bank[]
  slotsOf(open: boolean[], n: number): unknown[] | null
  daily(size: string, key: string, bank: Bank[], schedule: string[]): Puzzle
}

const html = readFileSync('public/crossy-mccrossword/index.html', 'utf8')
const block = (id: string) => html.split(`id="${id}">`)[1].split('</script>')[0].trim()
const source = /const Crossword = [\s\S]*?\n\}\)\(\);/.exec(html)![0]
const Crossword = new Function(`${source} return Crossword`)() as Engine
const bank = Crossword.parseBank(block('clue-bank'))
const schedule = block('schedule').split('\n')
const known = new Set(bank.map((b) => b.word))
const keyOf = (i: number) => new Date((Crossword.dayNumber(Crossword.FROM) + i) * 864e5).toISOString().slice(0, 10)
const answers = (p: Puzzle) => p.words.map((w) => w.cells.map((c) => p.solution[c]).join(''))

describe('the daily crossword', () => {
  it('has at least two clues for every answer, and each answer once', () => {
    expect(known.size).toBe(bank.length)
    for (const { word, clues } of bank) expect(new Set(clues.filter(Boolean)).size, word).toBeGreaterThanOrEqual(2)
  })

  it('makes a sound grid for every scheduled day, with no answer back within 60 days', () => {
    const last = new Map<string, number>()
    schedule.forEach((_, i) => {
      const puzzle = Crossword.daily('medium', keyOf(i), bank, schedule)
      expect(Crossword.slotsOf(puzzle.solution.map(Boolean), puzzle.n), keyOf(i)).toHaveLength(puzzle.words.length)
      for (const word of answers(puzzle)) {
        expect(known.has(word), `${keyOf(i)} ${word}`).toBe(true)
        expect(i - (last.get(word) ?? -Infinity), `${keyOf(i)} ${word}`).toBeGreaterThan(60)
        last.set(word, i)
      }
    })
  }, 60_000)

  it('still makes a puzzle for days outside the schedule', () => {
    for (const i of [-1, schedule.length]) expect(Crossword.daily('medium', keyOf(i), bank, schedule).words.length).toBeGreaterThan(10)
  })
})

describe('playing the crossword', () => {
  const page = html.replace(/<script src="\/(\w+)\.js"( data-page)?><\/script>/g, (_, file: string, attribute = '') =>
    `<script${attribute}>${readFileSync(`public/${file}.js`, 'utf8')}</script>`)
  const PREFIX = 'games_crossword_'
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))

  async function open(saved: Record<string, string> = {}) {
    const { window } = new JSDOM(page, {
      url: 'https://example.com/crossy-mccrossword/#daily', runScripts: 'dangerously', pretendToBeVisual: true,
      beforeParse(w: Window) {
        w.matchMedia = () => ({ matches: false, addEventListener() {} }) as unknown as MediaQueryList
        for (const [key, value] of Object.entries(saved)) w.localStorage.setItem(key, value)
      },
    })
    await wait(60)
    const $ = (selector: string) => window.document.querySelector(selector)
    const get = (key: string) => JSON.parse(window.localStorage.getItem(PREFIX + key) ?? 'null')
    const slot = `${window.Menu.today()}-medium`
    const press = (key: string, more = {}) => window.document.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }))
    const at = (i: number) => { if (!$(`.c.on[data-i="${i}"]`)) $(`.c[data-i="${i}"]`).dispatchEvent(new window.MouseEvent('pointerdown', { bubbles: true, cancelable: true })) }
    press('Q')
    const solution: string[] = get(`game_${slot}`).puzzle.solution
    const type = (i: number, letter = solution[i]) => { at(i); press(letter) }
    const squares = solution.flatMap((letter, i) => (letter ? [i] : []))
    return { window, $, get, slot, press, at, type, squares, solution, close: () => window.close() }
  }
  const wrongFor = (letter: string) => (letter === 'Z' ? 'Q' : 'Z')

  it('shows the puzzle again when the day changes while paused', async () => {
    const game = await open()
    game.$('#clock').click()
    expect(game.$('#app').classList.contains('paused')).toBe(true)
    game.$('#older').click()
    await wait(60)
    expect(game.$('#app').classList.contains('paused')).toBe(false)
    game.close()
  })

  it('does not say how many letters are wrong in a full grid', async () => {
    const game = await open()
    game.squares.forEach((i, n) => game.type(i, n < 3 ? wrongFor(game.solution[i]) : undefined))
    expect(game.$('#toast').textContent).toBe('Grid full, but something is wrong')
    game.close()
  })

  it('finishes when undo brings back the last right letter', async () => {
    const game = await open(), first = game.squares[0], last = game.squares.at(-1)!
    game.squares.forEach((i) => game.type(i, i === last ? wrongFor(game.solution[i]) : undefined))
    game.at(first)
    game.press('Delete')
    game.type(last)
    game.at(last)
    game.$('[data-check=letter]').click()
    game.press('z', { ctrlKey: true })
    expect(game.get(`game_${game.slot}`).done).toBe(true)
    game.close()
  })

  it('keeps a win from another tab, and gives none for a grid revealed there', async () => {
    const game = await open(), other = { '2026-01-02-medium': { ms: 1, help: 0, on: '2026-01-02' } }
    game.window.localStorage.setItem(`${PREFIX}wins`, JSON.stringify(other))
    game.squares.forEach((i) => game.type(i))
    expect(Object.keys(game.get('wins'))).toEqual(['2026-01-02-medium', game.slot])
    game.close()

    const revealed = await open()
    revealed.window.localStorage.setItem(`${PREFIX}starts`, JSON.stringify({ [revealed.slot]: { on: '2026-01-02', up: 1 } }))
    revealed.squares.forEach((i) => revealed.type(i))
    expect(revealed.get('wins')).toBeNull()
    revealed.close()
  })

  it('keeps the clock when the day changes', async () => {
    const game = await open()
    await wait(600)
    const { ms } = game.get(`game_${game.slot}`)
    game.$('#older').click()
    expect(game.get(`game_${game.slot}`).ms).toBeGreaterThan(ms)
    game.close()
  })
})
