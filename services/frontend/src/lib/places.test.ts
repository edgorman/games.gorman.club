import { readFileSync } from 'node:fs'

type Place = { id: string; name: string; keys: string[] }
type Round = { key: string; map: string; seconds: number; answers: Place[]; others: Place[] }
const load = () => {
  for (const file of ['sets', 'rules']) window.eval(readFileSync(`public/places/${file}.js`, 'utf8'))
  return window.eval('Places')
}
const Places = load()
const keys: string[] = Places.SETS.flatMap(({ id, around }: { id: string; around?: object }) => (around ? Object.keys(around).map((code) => `${id}/${code}`) : [id]))
const rounds: Round[] = keys.map((key) => Places.round(key))

describe('places', () => {
  it('has a map for every round, with a shape and a spot for each answer and no more', () => {
    for (const { key, map, answers } of rounds) {
      const { shapes, points, home } = JSON.parse(readFileSync(`public/places/${map}`, 'utf8'))
      const ids = [...answers.map((place) => place.id), ...(home ? [home] : [])].sort()
      expect(Object.keys(shapes).sort(), key).toEqual(ids)
      expect(Object.keys(points).sort(), key).toEqual(ids)
    }
  })

  it('never lets one name mean two answers', () => {
    for (const { key, answers } of rounds) {
      const all = answers.flatMap((place) => place.keys)
      expect(new Set(all).size, key).toBe(all.length)
      expect(all.every(Boolean), key).toBe(true)
    }
  })

  it('accepts every name as it is shown', () => {
    for (const round of rounds) for (const place of round.answers) expect(Places.entered(round, place.name, []).found?.id, `${round.key} ${place.name}`).toBe(place.id)
  })

  it('has the right number of each', () => {
    expect(rounds.filter((round) => !round.key.includes('/')).map((round) => [round.key, round.answers.length])).toEqual([['us-states', 50], ['europe', 46], ['english-counties', 48], ['tectonic-plates', 16]])
  })

  it('agrees about every border from both sides', () => {
    const around: Record<string, string> = Places.SETS.find((set: { around?: object }) => set.around).around
    for (const [code, all] of Object.entries(around)) for (const other of all.split(' ')) if (around[other]) expect(around[other].split(' '), `${code} ${other}`).toContain(code)
  })

  it('refuses a round that is not there', () => {
    for (const key of ['', 'nowhere', 'borders', 'borders/XXX', 'borders/toString', 'us-states/FRA', null]) expect(Places.round(key)).toBeNull()
  })

  it('knows a name that has been used, and one that is a real place elsewhere', () => {
    const europe = Places.round('europe')
    expect(Places.entered(europe, 'france', ['FRA']).again.name).toBe('France')
    expect(Places.entered(europe, 'peru', []).other.name).toBe('Peru')
  })

  it('goes through every country before a daily repeats one', () => {
    const seen = Array.from({ length: 118 }, (_, i) => Places.daily(new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10))).filter((key: string) => key.includes('/'))
    expect(new Set(seen).size).toBe(59)
  })
})
