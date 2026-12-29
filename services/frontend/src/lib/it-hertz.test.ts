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

describe('the It Hertz page', () => {
  const html = readFileSync('public/it-hertz/index.html', 'utf8')
  const script = [...html.matchAll(/<script>\n([\s\S]*?)<\/script>/g)].at(-1)![1]
  const saved = (key: string) => JSON.parse(localStorage.getItem(`games_it_hertz_${key}`) ?? 'null')
  const save = (key: string, value: unknown) => localStorage.setItem(`games_it_hertz_${key}`, JSON.stringify(value))
  const at = () => document.getElementById('game')!.dataset.at
  const run = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  const key = (name: string) => document.body.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true }))
  let played: number[]
  let added: [EventTarget, Parameters<typeof removeEventListener>][]

  async function press(what: string) {
    document.querySelector<HTMLElement>(`#row [data-do=${what}]`)!.click()
    await run(0)
  }

  async function open(hash: string) {
    document.body.innerHTML = /<body>([\s\S]*?)<script>/.exec(html)![1]
    history.replaceState(null, '', `/it-hertz/${hash}`)
    window.eval(['results', 'menu', 'it-hertz/rules'].map((file) => readFileSync(`public/${file}.js`, 'utf8')).join('\n') + script)
    await run(0)
  }

  async function pitch() {
    await press('begin')
    await run(5000)
    await press('lock')
  }

  beforeEach(() => {
    vi.useFakeTimers({ now: new Date('2026-12-29T12:00:00') })
    localStorage.clear()
    played = []
    const param = () => ({ value: 0, setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} })
    vi.stubGlobal('AudioContext', class {
      state = 'running'
      currentTime = 0
      createPeriodicWave() {}
      createGain() { return { gain: param(), connect: (to: unknown) => to } }
      createOscillator() {
        const frequency = param()
        return { frequency, setPeriodicWave() {}, connect: (to: unknown) => to, start: () => played.push(frequency.value), stop() {} }
      }
    })
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    vi.stubGlobal('requestAnimationFrame', () => 0)
    vi.stubGlobal('siteTheme', { get: () => 'dark', toggle() {}, subscribe() {} })
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null)
    added = []
    for (const target of [window, document]) {
      const add = target.addEventListener.bind(target)
      vi.spyOn(target, 'addEventListener').mockImplementation((...args: unknown[]) => {
        added.push([target, args as Parameters<typeof removeEventListener>])
        Reflect.apply(add, undefined, args)
      })
    }
  })

  afterEach(() => {
    for (const [target, args] of added) target.removeEventListener(...(args as Parameters<typeof target.removeEventListener>))
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('does not play a pitch again once enough of it was heard', async () => {
    await open('#daily')
    await press('begin')
    await run(1900)
    key('m')
    await press('begin')
    expect(at()).toBe('wait')
    expect(played).toHaveLength(1)
  })

  it('plays a pitch that was cut off at its start only once more', async () => {
    await open('#daily')
    for (let i = 0; i < 2; i++) {
      await press('begin')
      await run(300)
      key('m')
    }
    await press('begin')
    expect(at()).toBe('wait')
    expect(played).toHaveLength(2)
  })

  it('starts the wait again for a player who left during it', async () => {
    await open('#daily')
    await press('begin')
    await run(2500)
    await open('#daily')
    await press('begin')
    expect(at()).toBe('wait')
    await run(3000)
    expect(at()).toBe('tune')
    await open('#daily')
    await press('begin')
    expect(at()).toBe('tune')
  })

  it('shows the result of a daily that another tab finished, and keeps its other days', async () => {
    await open('#daily')
    await press('begin')
    await run(5000)
    const theirs = { '2026-12-28': [[300, 310]], '2026-12-29': [[300, 310], [400, 410], [500, 510], [600, 610], [700, 710]] }
    save('days', theirs)
    await press('lock')
    expect(at()).toBe('end')
    expect(saved('days')).toEqual(theirs)
  })

  it('does not score a solo round again that another tab finished', async () => {
    save('count', 3)
    await open('#solo')
    await pitch()
    const before = saved('rounds')
    await pitch()
    await pitch()
    expect(saved('solo')['middle/3/3'].n).toBe(1)
    save('rounds', before)
    await open('#solo')
    expect(document.getElementById('what')!.textContent).toContain('pitch 2 of 3')
    await press('begin')
    expect(at()).toBe('ready')
    expect(document.getElementById('what')!.textContent).toContain('pitch 1 of 3')
  })

  it('moves a daily that was left open overnight, and not begun, to the new day', async () => {
    await open('#daily')
    vi.setSystemTime(new Date('2026-12-30T08:00:00'))
    document.dispatchEvent(new Event('visibilitychange'))
    expect(document.getElementById('what')!.textContent).toContain('30 December')
  })

  it('keeps the score up when its button was tapped twice', async () => {
    save('count', 3)
    await open('#solo')
    for (let i = 0; i < 3; i++) await pitch()
    await press('end')
    await press('next')
    expect(at()).toBe('end')
    await run(500)
    await press('next')
    expect(at()).toBe('ready')
  })
})
