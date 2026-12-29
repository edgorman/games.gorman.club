import { readFileSync } from 'node:fs'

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
