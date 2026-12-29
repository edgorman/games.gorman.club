import { readFileSync } from 'node:fs'

for (const file of ['menu', 'it-hertz/rules']) window.eval(readFileSync(`public/${file}.js`, 'utf8'))
const Hertz = window.eval('Hertz')
const random = window.eval('Menu').random

describe('it hertz', () => {
  it('asks for whole pitches inside the range, and never starts the slider near the answer', () => {
    for (const [range, [, low, high]] of Object.entries<[string, number, number]>(Hertz.RANGES)) {
      const next = random(range)
      for (let i = 0; i < 2000; i++) {
        const { target, start } = Hertz.round(range, next)
        for (const hz of [target, start]) {
          expect(Number.isInteger(hz)).toBe(true)
          expect(hz).toBeGreaterThanOrEqual(low)
          expect(hz).toBeLessThanOrEqual(high)
        }
        expect(Math.abs(target - start)).toBeGreaterThan((high - low) / 10)
      }
    }
  })

  it('gives a different pitch from day to day', () => {
    const pitches = Array.from({ length: 365 }, (_, i) => Hertz.daily(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), random).target)
    expect(new Set(pitches).size).toBeGreaterThan(200)
  })

  it('puts every score in one band', () => {
    expect([0, 1, 3, 4, 10, 11, 25, 26, 50, 51, 1650].map(Hertz.band)).toEqual([0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5])
  })
})
