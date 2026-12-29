import { readFileSync } from 'node:fs'

window.eval(readFileSync('public/menu.js', 'utf8'))
window.eval(readFileSync('public/booster-catch/engine.js', 'utf8'))
const Booster = window.eval('Booster')
const Menu = window.eval('Menu')
type State = ReturnType<typeof Booster.start>

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// A plain autopilot: glide towards the target, burn three engines late, then one.
function pilot(s: State) {
  const h = s.plan.target === 'tower' ? Booster.along(s, Booster.PINS)[1] - Booster.ARMS : Booster.height(s)
  const weight = 1 + (0.35 * s.fuel) / Booster.LEVELS[s.plan.level].fuel, fall = -s.vy
  const off = -s.x - s.vx * 0.9, far = Math.abs(off)
  const want = Math.sign(off) * Math.min(38, Math.sqrt(2 * (h > 400 ? 2 : h > 120 ? 0.8 : 0.3) * far), far * (h < 150 ? 0.35 : 1))
  const cap = h < 8 ? 0.15 : h < 90 ? 0.4 : 1
  const turn = 0.44 * clamp((want - s.vx) * (h < 150 ? 0.09 : 0.12), -cap, cap) - s.a - s.w * 0.3
  const three = Math.sqrt(2 * (43.5 / weight - 9.81) * 0.75 * Math.max(0, h - 12) + 36)
  const one = Math.sqrt(2 * Math.max(0.6, (14.5 / weight - 9.81) * 0.7) * Math.max(0, h) + 2)
  const divert = h > 250 && far > 40 && (want - s.vx) * Math.sign(off) > 8 && s.a * Math.sign(off) > 0.25
  return { aim: Math.abs(turn) < 0.03 ? null : Math.sign(turn) * 0.44, burn: Math.abs(s.a) > 0.7 ? 0 : fall > three ? 3 : divert || (h < 140 && fall > one) ? 1 : 0 }
}
function fly(plan: object): State {
  const s = Booster.start(plan)
  while (!s.end && s.t < 200) Booster.step(s, pilot(s))
  return s
}

describe('booster flights', () => {
  it.each(['pad', 'ship', 'tower'])('can be landed on the %s from nearly every start', (target) => {
    const flights = Array.from({ length: 60 }, (_, i) => fly(Booster.plan(Menu.random(`test ${i}`), 'normal', target)))
    expect(flights.filter((s) => s.end?.points > 0).length).toBeGreaterThanOrEqual(48)
  })

  it('crashes a booster that nobody flies', () => {
    const s = Booster.start(Booster.plan(Menu.random('still'), 'easy', 'pad'))
    while (!s.end) Booster.step(s, { aim: null, burn: 0 })
    expect(s.end.points).toBe(0)
  })

  it('never burns below the least thrust or above three engines', () => {
    for (const [burn, thrust] of [[0, 0], [0.1, Booster.MIN], [2, 2], [9, Booster.MAX]]) {
      const s = Booster.start(Booster.plan(Menu.random('thrust')))
      for (let i = 0; i < 60; i++) Booster.step(s, { aim: 0, burn })
      expect(s.one).toBeCloseTo(thrust)
    }
  })

  it('carries on the same after being saved', () => {
    const plan = Booster.plan(Menu.random('saved'))
    let s = Booster.start(plan)
    while (!s.end) s = Booster.step(JSON.parse(JSON.stringify(s)), pilot(s))
    expect(s.end).toEqual(fly(plan).end)
  })

  // A change here gives players who have not flown a day's landing a different one from those who have.
  it('keeps the daily landing of a given day', () => {
    const { target, x, y, wind } = Booster.plan(Menu.random('booster 2026-12-29'))
    expect([target, Math.round(x), Math.round(y), wind.toFixed(1)]).toMatchInlineSnapshot(`
      [
        "tower",
        -138,
        1978,
        "-7.4",
      ]
    `)
  })
})
