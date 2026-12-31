import { readFileSync } from 'node:fs'

window.eval(readFileSync('public/menu.js', 'utf8'))
window.eval(readFileSync('public/booster-catch/engine.js', 'utf8'))
const Booster = window.eval('Booster')
const Menu = window.eval('Menu')
type State = ReturnType<typeof Booster.start>

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

// A plain autopilot: glide towards the pad, burn three engines late, then one.
function pilot(s: State) {
  const h = Booster.height(s), fall = -s.vy, weight = 1 + (0.35 * s.fuel) / Booster.LEVELS[s.plan.level].fuel
  const off = -s.x - s.vx * 0.9, far = Math.abs(off)
  const near = Math.sign(off) * Math.min(38, Math.sqrt(2 * (h > 120 ? 0.6 : 0.22) * far), far * (h < 150 ? 0.35 : 1))
  const more = (h > 300 ? clamp(-s.x / Math.max(3, (h / Math.max(fall, 40)) * 0.8), -130, 130) : near) - s.vx
  const cap = h < 8 ? 0.15 : h < 90 ? 0.7 : 1
  const three = Math.sqrt(2 * (43.5 / weight - 9.81) * 0.75 * Math.max(0, h - 12) + 36)
  const one = Math.sqrt(2 * Math.max(0.6, (14.5 / weight - 9.81) * 0.7) * Math.max(0, h) + 2)
  const divert = h > 150 && far > 15 && more * Math.sign(off) > 4 && s.a * Math.sign(off) > 0.2
  return { aim: 0.44 * clamp(more * (h < 150 ? 0.09 : 0.12), -cap, cap), burn: Math.abs(s.a) > 0.7 ? 0 : fall > three || (divert && far > 120 && s.fuel > 16) ? 3 : divert || (h < 140 && fall > one) ? 1 : 0 }
}
function fly(plan: object): State {
  const s = Booster.start(plan)
  while (!s.end && s.t < 200) Booster.step(s, pilot(s))
  return s
}

describe('booster flights', () => {
  it.each(['easy', 'normal', 'hard'])('can be landed from nearly every start on %s', (level) => {
    const flights = Array.from({ length: 60 }, (_, i) => fly(Booster.plan(Menu.random(`test ${i}`), level)))
    expect(flights.filter((s) => s.end?.points > 0).length).toBeGreaterThanOrEqual(57)
  })

  it('starts engines first, in line with its path, and only swings upright near the ground', () => {
    const s = Booster.start(Booster.plan(Menu.random('entry')))
    while (Booster.height(s) > Booster.HIGH + 60) {
      expect(Math.abs(s.a - Math.atan2(-s.vx, -s.vy))).toBeLessThan(0.1)
      Booster.step(s, { aim: null, burn: 0 })
    }
    expect(Math.abs(s.a)).toBeGreaterThan(0.05)
    while (Booster.height(s) > 100) Booster.step(s, { aim: null, burn: 0 })
    expect(Math.abs(s.a)).toBeLessThan(0.02) // upright near the ground
  })

  it('crashes a booster that nobody flies', () => {
    const s = Booster.start(Booster.plan(Menu.random('still'), 'easy'))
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

  it('follows the guide for a drag within the margin, and steers smoothly from its edge', () => {
    const rad = (deg: number) => (deg * Math.PI) / 180
    const wedge = (deg: number) => ({ best: rad(deg), lo: rad(deg - 15), hi: rad(deg + 15) })
    for (const angle of [0, 10, -14]) expect(Booster.steer(rad(angle), wedge(0))).toBeCloseTo(0)
    expect(Booster.steer(rad(20), wedge(0))).toBeCloseTo(rad(6))
    expect(Booster.steer(rad(-60), wedge(0))).toBeCloseTo(rad(-54))
    expect(Booster.steer(rad(170), wedge(0))).toBeCloseTo(rad(90))
    for (const angle of [6, 20, 34]) expect(Booster.steer(rad(angle), wedge(20))).toBeCloseTo(rad(20))
    expect(Booster.steer(rad(90), wedge(20))).toBeCloseTo(rad(90))
    expect(Booster.steer(rad(-90), wedge(20))).toBeCloseTo(rad(-90))
  })

  it('guides against the sideways speed and towards the pad, and straight down once there', () => {
    const lean = (x: number, vx: number) => Booster.guide(Object.assign(Booster.start(Booster.plan(Menu.random('guide'))), { x, vx, y: 200, vy: -40, a: 0 }))
    expect(Math.abs(lean(0, 0))).toBe(0)
    expect(lean(0, 10)).toBeLessThan(-0.1)
    expect(lean(-60, 0)).toBeGreaterThan(0.1)
  })

  it('opens the wedge out to the edges of the pad just above it', () => {
    const wedge = (x: number, h: number) => {
      const { lo, hi } = Booster.wedge(Object.assign(Booster.start({ ...Booster.plan(Menu.random('wedge')), biome: 'desert' }), { x, vx: 0, y: h + Booster.TALL / 2, vy: -10, a: 0 }))
      return [lo, hi].map((v) => Math.round((v * 180) / Math.PI))
    }
    expect(wedge(0, 400)).toEqual([-15, 15])
    expect(wedge(0, Booster.PAD)).toEqual([-45, 45])
    expect(wedge(0, 1)).toEqual([-75, 75])
    const [lo, hi] = wedge(-16, Booster.PAD) // left of the middle, so the right edge is further round
    expect(-lo).toBeGreaterThan(hi)
    const [from, to] = wedge(-60, Booster.PAD) // not over the pad
    expect(to - from).toBe(30)
  })

  it('lands over the pad when every burn follows the guide', () => {
    const flights = Array.from({ length: 60 }, (_, i) => {
      const s = Booster.start(Booster.plan(Menu.random(`guided ${i}`)))
      while (!s.end && s.t < 200) Booster.step(s, { aim: Booster.guide(s), burn: pilot(s).burn })
      return s
    })
    expect(flights.filter((s) => s.end?.points > 0).length).toBeGreaterThanOrEqual(54)
  })

  it.each(['easy', 'normal', 'hard'])('lands within the limits of %s when thrust follows the brake line', (level) => {
    const flights = Array.from({ length: 60 }, (_, i) => {
      const s = Booster.start(Booster.plan(Menu.random(`line ${i}`), level))
      while (!s.end && s.t < 200) Booster.step(s, { aim: Booster.guide(s), burn: Booster.brake(s) })
      return s
    })
    expect(flights.filter((s) => s.end?.points > 0).length).toBeGreaterThanOrEqual(51)
  })

  it('says it is too soon to burn high up', () => {
    expect(Booster.brake(Booster.start(Booster.plan(Menu.random('soon'))))).toBe(0)
  })

  it('adds no sideways speed when burning straight down, even while it still leans', () => {
    const burn = (aim: number) => {
      const s = Object.assign(Booster.start({ ...Booster.plan(Menu.random('upright')), wind: 0 }), { x: 0, y: 300, vx: 0, vy: -40, a: 0.4 })
      for (let i = 0; i < 60; i++) Booster.step(s, { aim, burn: 2 })
      return Math.abs(s.vx)
    }
    expect(burn(0)).toBeLessThan(1)
    expect(burn(0.4)).toBeGreaterThan(5)
  })

  it('carries on the same after being saved', () => {
    const plan = Booster.plan(Menu.random('saved'))
    let s = Booster.start(plan)
    while (!s.end) s = Booster.step(JSON.parse(JSON.stringify(s)), pilot(s))
    expect(s.end).toEqual(fly(plan).end)
  })

  // A change here gives players who have not flown a day's landing a different one from those who have.
  it('keeps the daily landing of a given day', () => {
    const { biome, x, y, wind } = Booster.plan(Menu.random('booster 2026-12-29'))
    expect([biome, Math.round(x), Math.round(y), wind.toFixed(1)]).toMatchInlineSnapshot(`
      [
        "desert",
        -833,
        2572,
        "6.0",
      ]
    `)
  })
})
