import { readFileSync } from 'node:fs'

for (const file of ['menu', 'it-hertz/rules']) window.eval(readFileSync(`public/${file}.js`, 'utf8'))
const Hertz = window.eval('Hertz')
const random = window.eval('Menu').random

describe('it hertz', () => {
  it('asks for whole pitches inside the range, with neither the slider nor the pitch before near the answer', () => {
    for (const [range, [, low, high]] of Object.entries<[string, number, number]>(Hertz.RANGES)) {
      const round: { target: number; start: number }[] = Hertz.round(range, 2000, random(range))
      expect(round).toHaveLength(2000)
      round.forEach(({ target, start }, i) => {
        for (const hz of [target, start]) {
          expect(Number.isInteger(hz)).toBe(true)
          expect(hz).toBeGreaterThanOrEqual(low)
          expect(hz).toBeLessThanOrEqual(high)
        }
        for (const near of [start, round[i - 1]?.target ?? Infinity]) expect(Math.abs(target - near)).toBeGreaterThan((high - low) / 10)
      })
    }
  })

  it('gives different pitches from day to day', () => {
    const days = Array.from({ length: 365 }, (_, i) => JSON.stringify(Hertz.daily(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), random)))
    expect(new Set(days).size).toBe(365)
  })

  it('puts every pitch in one band, which doubles like the rating', () => {
    expect([0, 1, 3, 4, 7, 8, 15, 16, 31, 32, 63, 64, 1650].map(Hertz.band)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6])
  })
})
