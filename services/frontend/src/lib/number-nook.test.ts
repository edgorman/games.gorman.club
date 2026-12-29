import { readFileSync } from 'node:fs'

type Step = { rank: number; place?: [number, number]; cut?: [number, number][] }
type Puzzle = { grid: number[]; solution: number[] }

// The engine is the page's first inline script.
const engine = /const Sudoku = [\s\S]*?\n}\)\(\);/.exec(readFileSync('public/number-nook/index.html', 'utf8'))![0]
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
