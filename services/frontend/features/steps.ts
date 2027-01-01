import { readFileSync } from 'node:fs'
import { cleanup, render, screen } from '@testing-library/react'
import { Then, When } from 'quickpickle'
import { createElement } from 'react'
import { MemoryRouter } from 'react-router-dom'
import { Given } from 'quickpickle'
import App from '../src/App'
// @ts-expect-error -- plain JS with no declarations
import worker from '../worker/index.js'

const SITES: Record<string, string> = { production: 'https://example.com', staging: 'https://staging.example.com' }
const SHELL = '<!doctype html><html><head><title>Example</title></head></html>'

When('a robot opens {} on the {word} site', async (world, path: string, site: string) => {
  const assets = async (input: Request | URL) =>
    new URL(input instanceof Request ? input.url : input).pathname === '/config.json'
      ? Response.json({ siteUrl: SITES.production })
      : new Response(SHELL)
  const response: Response = await worker.fetch(new Request(SITES[site] + path), { ASSETS: { fetch: assets } })
  world.headers = response.headers
  world.page = await response.text()
})

Then('indexing is {word}', (world, indexing: string) => {
  const refused = world.headers.get('X-Robots-Tag') === 'noindex' || world.page.includes('Disallow: /')
  expect(refused ? 'refused' : 'allowed').toBe(indexing)
})

When('someone opens {} on the {word} site', async (world, path: string, environment: string) => {
  const assets = async (input: Request | URL) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input)
    world.served = pathname
    return pathname === '/config.json' ? Response.json({ siteUrl: SITES.production, environment }) : new Response(SHELL)
  }
  await worker.fetch(new Request(SITES[environment] + path), { ASSETS: { fetch: assets } })
})

Then(/^they get (the page|the hub)$/, (world, page: string) => {
  expect(world.served).toBe(page === 'the hub' ? '/' : '/room-demo/')
})

When('a game that has opened to its menu', (world) => {
  world.played = 'the menu'
  history.replaceState(null, '', '/')
  document.body.innerHTML = '<header><a href="/" aria-label="All games"></a></header><main></main>'
  window.eval(readFileSync('public/menu.js', 'utf8'))
  window.eval('Menu').page({
    view: () => ({ title: 'Title', text: 'Text', daily: 'Daily', solo: 'Solo' }),
    play: (mode: string) => { world.played = mode === 'daily' ? 'the daily game' : 'a solo game' },
  })
})

When(/^someone chooses (Daily|Solo|Multiplayer)$/, (_, mode: string) => {
  const button = [...document.querySelectorAll('button')].find((b) => b.textContent === mode)
  if (!button) throw new Error(`The menu has no ${mode} button`)
  button.click()
})

Then(/^they get (the daily game|a solo game|the menu)$/, (world, result: string) => {
  expect(world.played).toBe(result)
  expect(document.documentElement.classList.contains('at-menu')).toBe(result === 'the menu')
})

When('a game with multiplayer that has opened to its menu', (world) => {
  history.replaceState(null, '', '/')
  document.body.innerHTML = '<header><a href="/" aria-label="All games"></a></header><main></main>'
  window.eval(readFileSync('public/menu.js', 'utf8'))
  window.eval('Menu').page({
    view: () => ({ title: 'Title', text: 'Text', daily: 'Daily', solo: 'Solo', multiplayer: 'With others' }),
    play: (mode: string) => { world.played = mode },
  })
})

When('a game that will never have multiplayer has opened to its menu', () => {
  history.replaceState(null, '', '/')
  document.body.innerHTML = '<header><a href="/" aria-label="All games"></a></header><main></main>'
  window.eval(readFileSync('public/menu.js', 'utf8'))
  window.eval('Menu').page({
    view: () => ({ title: 'Title', text: 'Text', daily: 'Daily', solo: 'Solo', multiplayer: false }),
    play: () => {},
  })
})

When('a game with an archive that has opened to its menu on {int} January', (world, day: number) => {
  history.replaceState(null, '', '/')
  document.body.innerHTML = '<header><a href="/" aria-label="All games"></a></header><main></main>'
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
  window.eval(readFileSync('public/menu.js', 'utf8'))
  const Menu = window.eval('Menu')
  Menu.today = () => `2027-01-0${day}`
  Menu.page({
    calendar: { first: '2026-12-01', key: [], streak: () => 0, mark: () => '' },
    view: () => ({ title: 'Title', text: 'Text', daily: 'Daily', solo: 'Solo' }),
    play: (_: string, _fresh: boolean, picked: string) => { world.picked = picked },
  })
})

When('someone picks {int} January in the archive', (_, day: number) => {
  document.querySelector<HTMLButtonElement>('[data-menu-mode=days]')!.click()
  document.querySelector<HTMLButtonElement>(`[data-day="2027-01-0${day}"]`)!.click()
})

Then('they get the daily of {int} January', (world, day: number) => {
  expect(world.picked).toBe(`2027-01-0${day}`)
})

Then('the menu offers only Daily and Solo', () => {
  expect([...document.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Daily', 'Solo'])
})

When('a game without a daily that has opened to its menu', () => {
  history.replaceState(null, '', '/')
  document.body.innerHTML = '<header><a href="/" aria-label="All games"></a></header><main></main>'
  window.eval(readFileSync('public/menu.js', 'utf8'))
  window.eval('Menu').page({ view: () => ({ title: 'Title', text: 'Text', solo: 'Solo' }), play: () => {} })
})

Then('the menu offers Solo and Multiplayer, but no Daily', () => {
  expect([...document.querySelectorAll('.gm-mode button')].map((b) => b.textContent)).toEqual(['Solo', 'Multiplayer'])
})

Then('they get a game with others', (world) => {
  expect(world.played).toBe('multiplayer')
})

When('a room with a host and a friend', (world) => {
  window.eval(readFileSync('public/party.js', 'utf8'))
  document.body.innerHTML = '<main></main>'
  world.enter = (role: 'host' | 'player' | 'stage', id: string) => {
    const nothing = () => {}
    let hear: (message: object) => void = nothing
    Object.assign(window, {
      Room: {
        has: (_game: string, as: string) => as === role,
        join: (options: { on: typeof hear }) => { hear = options.on; return { show: nothing, mine: nothing, say: nothing, leave: nothing, close: nothing } },
      },
    })
    const party = window.eval('Party')(document.querySelector('main'), { slug: 'example', title: 'Example', screen: nothing, show: nothing })
    party.open(role === 'stage' ? '#screen/BCDF' : '#multiplayer/BCDF')
    hear({ t: 'welcome', id, state: { host: { name: 'Ann', data: null }, game: null }, players: { p1: { name: 'Bob', data: null } }, here: { host: true, stages: 1, players: ['p1'] } })
    world.party = party
  }
})

When(/^the (host|friend) looks at the waiting room$/, (world, who: string) => {
  world.enter(who === 'host' ? 'host' : 'player', who === 'host' ? 'host' : 'p1')
})

When('a big screen joins', (world) => {
  world.enter('stage', 's1')
})

Then(/^starting the game is (offered|not offered)$/, (_, offered: string) => {
  expect(document.body.textContent).toContain('2 players')
  expect(document.querySelectorAll('#pt-go')).toHaveLength(offered === 'offered' ? 1 : 0)
})

Then("it isn't one of the players", (world) => {
  expect(world.party.players.map((player: { name: string }) => player.name)).toEqual(['Ann', 'Bob'])
})

When(/^a room where friends are playing (a game that lasts for days|any other game)$/, (world, kind: string) => {
  window.eval(readFileSync('public/party.js', 'utf8'))
  document.body.innerHTML = '<main></main>'
  const nothing = () => {}
  Object.assign(window, {
    Room: {
      has: (_game: string, as: string) => as === 'player',
      join: (options: { on: (message: object) => void }) => { world.hear = options.on; return { mine: nothing, say: nothing, leave: nothing, close: nothing } },
    },
  })
  window.eval('Party')(document.querySelector('main'), { slug: 'example', title: 'Example', days: kind !== 'any other game', draw: nothing, show: nothing }).open('#multiplayer/BCDF')
  world.hear({ t: 'welcome', id: 'p1', state: { host: { name: 'Ann', data: null }, game: {} }, players: { p1: { name: 'Bob', data: null } }, here: { host: true, stages: 0, players: ['p1'] } })
  expect(document.querySelector<HTMLElement>('.pt-bar')!.hidden).toBe(true)
})

When("the host's phone is locked", (world) => {
  world.hear({ t: 'here', here: { host: false, stages: 0, players: ['p1'] } })
})

Then(/^the friend is (not told to wait|told to wait for the host)$/, (_, told: string) => {
  expect(document.querySelector<HTMLElement>('.pt-bar')!.hidden).toBe(told === 'not told to wait')
})

const loadBots = () => {
  window.eval(readFileSync('public/fairway-finder/bots.js', 'utf8'))
  return window.eval('Bots')
}

When('a golfer who has been alone for {int} seconds on hole {int}', (world, seconds: number, hole: number) => {
  world.bots = loadBots().joining(seconds, hole - 1)
})

Then('{int} bots join the round', (world, bots: number) => {
  expect(world.bots).toBe(bots)
})

When('a golf round with {int} bots', (world, bots: number) => {
  world.bots = bots
})

When('{int} real players have a place in it', (world, players: number) => {
  world.bots = loadBots().staying(world.bots, players)
})

Then('{int} bots stay', (world, bots: number) => {
  expect(world.bots).toBe(bots)
})

When('a bot on hole 3 that has swung twice', (world) => {
  world.bot = { hole: 2, strokes: 2 }
})

When('the only player is on hole {int} and has swung {int} times', (world, hole: number, strokes: number) => {
  world.pace = loadBots().pace(world.bot, [{ hole: hole - 1, strokes }])
})

When('one player is on hole 2 and another is on hole 5', (world) => {
  world.pace = loadBots().pace(world.bot, [{ hole: 1, strokes: 0 }, { hole: 4, strokes: 0 }])
})

Then(/^the bot (plays|lets the player go next|hurries|waits for the player)$/, (world, does: string) => {
  const paces: Record<string, string> = { plays: 'play', 'lets the player go next': 'linger', hurries: 'hurry', 'waits for the player': 'wait' }
  expect(world.pace).toBe(paces[does])
})

When(/^a golfer whose holes took ([\d, ]+) strokes$/, (world, strokes: string) => {
  const scores = strokes.split(',').map(Number)
  world.hot = loadBots().onFire([scores], scores.map(() => 4))
})

Then(/^the streak is (hot|cold)$/, (world, streak: string) => {
  expect(world.hot).toBe(streak === 'hot')
})

When(/^a bot that draws ([\d.]+) for the hole and a (hot|cold) player$/, (world, draw: string, streak: string) => {
  world.form = loadBots().form(Number(draw), streak === 'hot')
})

Then(/^it plays (ordinarily|well|sharply)$/, (world, how: string) => {
  expect(world.form).toBe(['ordinarily', 'well', 'sharply'].indexOf(how))
})

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const weatherOn = (month: string, course: number) => {
  window.eval(readFileSync('public/fairway-finder/weather.js', 'utf8'))
  return window.eval('Weather').on(MONTHS.indexOf(month), course)
}

When('the weather on course {int} in {word}', (world, course: number, month: string) => {
  world.look = () => weatherOn(month, course)
  world.sky = world.look()
})

Then('it is the same each time it is looked up', (world) => {
  expect(world.look()).toEqual(world.sky)
})

When('the weather on {int} courses in {word}', (world, courses: number, month: string) => {
  weatherOn(month, 0)
  const { on } = window.eval('Weather')
  world.kinds = Array.from({ length: courses }, (_, course) => on(MONTHS.indexOf(month), course + 1).kind)
})

Then('about {int} in 100 have rain or snow', (world, wet: number) => {
  const share = world.kinds.filter((kind: string) => kind === 'rain' || kind === 'snow').length / world.kinds.length
  expect(Math.abs(share * 100 - wet)).toBeLessThan(3)
})

Then(/^(some|no) courses have (frost|snow)$/, (world, some: string, kind: string) => {
  expect(world.kinds.includes(kind)).toBe(some === 'some')
})

const december = (day: string | number) => `2026-12-${String(day).trim().padStart(2, '0')}`
const loadRecord = () => {
  window.eval(readFileSync('public/solitaire/record.js', 'utf8'))
  return window.eval('Record')
}
const played = (game: object) => ({ draw: 1, seconds: 200, moves: 120, counted: true, ...game })

When(/^a player who won the daily deals of ([\d, ]+) December$/, (world, days: string) => {
  world.rules = loadRecord()
  world.record = world.rules.fresh()
  for (const day of days.split(',').map(december)) {
    world.rules.begin(world.record, played({ daily: day }))
    world.rules.win(world.record, played({ daily: day }), 900, day)
  }
})

When('they started the daily deal of {int} December without winning it', (world, day: number) => {
  world.rules.begin(world.record, played({ daily: december(day) }))
})

When('they look at their statistics on {int} December', (world, day: number) => {
  world.today = december(day)
})

When('they win the daily deal of {int} December as practice on {int} December', (world, day: number, today: number) => {
  world.today = december(today)
  world.rules.begin(world.record, played({ daily: december(day), practice: true }))
  world.rules.win(world.record, played({ daily: december(day), practice: true }), 900, world.today)
})

Then('their daily streak is {int}', (world, streak: number) => {
  expect(world.rules.daily(world.record, world.today).streak).toBe(streak)
})

Then('{int} December shows as won later', (world, day: number) => {
  expect(world.record.days[december(day)].on).toBe(world.today)
  expect(world.rules.onTime(world.record, december(day))).toBe(false)
})

When('a player with a solo winning streak of {int}', (world, streak: number) => {
  world.rules = loadRecord()
  world.record = world.rules.fresh()
  Object.assign(world.record.draw1, { played: streak, won: streak, streak, top: streak })
  world.before = streak
})

When('they start a deal, restart it and win it', (world) => {
  world.rules.begin(world.record, played({}))
  const again = world.rules.restarted(played({}), false)
  if (!again.counted) world.rules.begin(world.record, again)
  world.rules.win(world.record, again, 900, december(12))
})

When('they win a deal and then win the same deal again', (world) => {
  world.rules.begin(world.record, played({}))
  world.rules.win(world.record, played({}), 900, december(12))
  const again = world.rules.restarted(played({}), true)
  if (!again.counted) world.rules.begin(world.record, again)
  world.rules.win(world.record, again, 900, december(12))
})

When('they start a deal and swap it for a new one', (world) => {
  world.rules.begin(world.record, played({}))
  world.rules.abandon(world.record, played({}))
})

Then('their solo winning streak is {int}', (world, streak: number) => {
  expect(world.record.draw1.streak).toBe(streak)
})

Then('{int} more solo game counts as played', (world, more: number) => {
  expect(world.record.draw1.played).toBe(world.before + more)
})

When('a player with no games played', (world) => {
  world.rules = loadRecord()
  world.record = world.rules.fresh()
})

When(/^they win a (Daily|Draw 1|Draw 3) game$/, (world, kind: string) => {
  const game = played(kind === 'Daily' ? { daily: december(12) } : { draw: Number(kind.slice(-1)) })
  world.rules.begin(world.record, game)
  world.rules.win(world.record, game, 900, december(12))
})

Then(/^only their (Daily|Draw 1|Draw 3) statistics show a win$/, (world, kind: string) => {
  const wins = { Daily: world.rules.daily(world.record, december(12)).won, 'Draw 1': world.record.draw1.won, 'Draw 3': world.record.draw3.won }
  expect(wins).toEqual({ Daily: 0, 'Draw 1': 0, 'Draw 3': 0, [kind]: 1 })
})

const loadRicher = () => {
  const html = readFileSync('public/millionaire/index.html', 'utf8')
  window.eval(readFileSync('public/menu.js', 'utf8'))
  const Engine = window.eval(`${/const Engine = [\s\S]*?\n\}\)\(\);/.exec(html)?.[0]} Engine`)
  return { Engine, bank: JSON.parse(/id="question-bank">([\s\S]*?)<\/script>/.exec(html)?.[1] ?? '') }
}

When('the built-in questions', (world) => {
  Object.assign(world, loadRicher())
})

When('someone plays the daily every day for {int} days', (world, days: number) => {
  world.dailies = Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10)
    return Array.from({ length: 15 }, (_step, level) => world.Engine.daily(world.bank, day, level, window.eval('Menu').random))
  })
})

Then('no question comes back within {int} days', (world, days: number) => {
  const last = new Map<string, number>()
  world.dailies.flatMap((daily: { question: string }[], day: number) => daily.map(({ question }) => ({ question, day }))).forEach(({ question, day }: { question: string, day: number }) => {
    expect(day - (last.get(question) ?? -Infinity), question).toBeGreaterThanOrEqual(days)
    last.set(question, day)
  })
})

Then('no two questions in a row have the same category', (world) => {
  for (const daily of world.dailies) daily.forEach((q: { category: string }, i: number) => expect(q.category).not.toBe(daily[i - 1]?.category))
})

When('a question of your own for step 1', (world) => {
  const { Engine, bank } = loadRicher()
  const own = { tier: 1, category: 'Our own', question: 'Mine?', correct: 'Yes', wrong: ['No', 'Maybe', 'Never'] }
  world.show = Engine.create({ bank: Engine.mix({ questions: [own], fill: true }, bank), instantAnswers: true })
})

When(/^someone plays step 1 for the (first|second) time$/, (world, time: string) => {
  for (let i = 0; i < (time === 'first' ? 1 : 2); i++) {
    world.show.dispatch('NEW', { name: 'Ann' })
    world.show.dispatch('SHOW_QUESTION')
  }
})

Then(/^the question is (your own|built in)$/, (world, whose: string) => {
  expect(world.show.state.q.text === 'Mine?' ? 'your own' : 'built in').toBe(whose)
})

When('a hosted show where the contestant has asked the audience', (world) => {
  const { Engine, bank } = loadRicher()
  world.show = Engine.create({ bank, instantAnswers: true })
  world.tv = () => Engine.stageView(world.show.state)
  world.show.dispatch('NEW', { name: 'Ann' })
  world.show.dispatch('SHOW_QUESTION')
  world.show.dispatch('AUDIENCE', { ask: 'vote' })
})

When('{int} phones vote for A and {int} votes for B', (world, a: number, b: number) => {
  for (let i = 0; i < a + b; i++) world.show.dispatch('VOTE', { id: `p${i}`, ask: 'vote', i: i < a ? 0 : 1 })
})

When('a phone votes for A and then for B', (world) => {
  for (const i of [0, 1]) world.show.dispatch('VOTE', { id: 'p1', ask: 'vote', i })
})

When('the vote closes', (world) => {
  world.show.dispatch('COUNT')
})

Then('the TV shows {int}% for A and {int}% for B', (world, a: number, b: number) => {
  expect(world.tv().panel.votes).toEqual([a, b, 0, 0])
})

Then('the TV shows {int} votes, but not for what', (world, votes: number) => {
  expect(world.tv().panel).toMatchObject({ votes: null, voted: { length: votes } })
  expect(JSON.stringify(world.tv())).not.toContain('ballots')
})

const newRace = (seed = 'example') => {
  const { Game, ROWS } = window.eval(`${readFileSync('public/tetris/engine.js', 'utf8')};({ Game, ROWS })`)
  window.eval(readFileSync('public/menu.js', 'utf8'))
  const game = new Game({ random: window.eval('Menu').random(seed) })
  Object.assign(game.s, { junk: [], t: 0 })
  return { game, ROWS }
}

When('two players in the same race', (world) => {
  world.racers = [newRace().game, newRace().game]
})

When('one drops every piece and the other holds some', (world) => {
  world.given = world.racers.map((game: ReturnType<typeof newRace>['game'], holds: number) => {
    const given: string[] = []
    for (let i = 0; i < 40; i++) {
      game.s.grid.forEach((row: number[]) => row.fill(0))
      given.push(game.s.piece.kind)
      if (holds && i === 5) {
        game.hold()
        given.push(game.s.piece.kind)
      }
      game.drop()
    }
    return given.slice(0, 40)
  })
})

Then('both were given the same pieces', (world) => {
  expect(new Set(world.given[0]).size).toBe(7)
  expect(world.given[1]).toEqual(world.given[0])
})

When(/^a player in a race with (no|\d+) junk(?: rows)? on (?:its|their) way$/, (world, coming: string) => {
  world.race = newRace()
  if (coming !== 'no') world.race.game.s.junk.push({ n: Number(coming), hole: 0 })
})

When('they clear {int} rows at once', (world, rows: number) => {
  const { game, ROWS } = world.race
  for (let i = 1; i <= rows; i++) game.s.grid[ROWS - i].fill(1, 0, 9)
  game.s.grid[ROWS - 5][0] = 1
  game.spawn('I')
  game.rotate(1)
  while (game.shift(1));
  game.drop()
})

Then('{int} junk rows go to a rival', (world, junk: number) => {
  const sent = world.race.game.events.filter((event: { type: string }) => event.type === 'send')
  expect(sent.reduce((sum: number, event: { rows: number }) => sum + event.rows, 0)).toBe(junk)
})

Then('{int} junk rows are still on their way', (world, left: number) => {
  expect(world.race.game.s.junk.reduce((sum: number, { n }: { n: number }) => sum + n, 0)).toBe(left)
})

const loadPlaces = () => {
  for (const file of ['sets', 'rules']) window.eval(readFileSync(`public/places/${file}.js`, 'utf8'))
  return window.eval('Places')
}

When(/^a round of (\S+)$/, (world, key: string) => {
  world.places = loadPlaces()
  world.round = world.places.round(key)
  world.named = []
})

When(/^the player has named (\S+)$/, (world, id: string) => {
  world.named.push(id)
})

When(/^the player types "([^"]*)"( and presses Enter)?$/, (world, text: string, enter?: string) => {
  world.counted = world.places[enter ? 'entered' : 'typed'](world.round, text, world.named).found?.name ?? 'nothing'
})

Then(/^(.+) counts$/, (world, place: string) => {
  expect(world.counted).toBe(place)
})

When(/^the dailies of (\d+) days from (\S+)$/, (world, days: string, first: string) => {
  const { daily } = (world.places = loadPlaces())
  world.dailies = Array.from({ length: Number(days) }, (_, i) => daily(new Date(Date.parse(first) + i * 864e5).toISOString().slice(0, 10)))
})

Then('no day has the same round as the day before', (world) => {
  world.dailies.slice(1).forEach((key: string, i: number) => expect(key).not.toBe(world.dailies[i]))
})

Then('{int} of them are about one country', (world, count: number) => {
  expect(world.dailies.filter((key: string) => key.includes('/'))).toHaveLength(count)
})

const loadBooster = () => {
  window.eval(readFileSync('public/menu.js', 'utf8'))
  window.eval(readFileSync('public/booster-catch/engine.js', 'utf8'))
  return window.eval('Booster')
}
// Just above its pad, falling straight. The step after this one says how it comes down.
const above = (off = 0, fuel = 50, level = 'normal') => {
  const Booster = loadBooster()
  const s = Booster.start({ ...Booster.plan(() => 0.5, level, 'desert'), wind: 0 })
  return { Booster, s: Object.assign(s, { x: off, y: Booster.TALL / 2 + 0.01, vx: 0, a: 0, fuel: (s.fuel * fuel) / 100 }) }
}

When('two players who open the daily landing of 29 December', (world) => {
  const Booster = loadBooster()
  world.plans = [1, 2].map(() => Booster.plan(window.eval('Menu').random('booster 2026-12-29')))
})

Then('they get the same place, start and wind', (world) => {
  expect(world.plans[0]).toEqual(world.plans[1])
})

Then('the difficulty is normal', (world) => {
  expect(world.plans[0].level).toBe('normal')
})

When('a booster over the middle of the pad on {word}', (world, level: string) => {
  world.flight = above(0, 50, level)
})

When('a booster {int} metres from the middle of the pad with {int}% of its fuel', (world, off: number, fuel: number) => {
  world.flight = above(off, fuel)
})

When(/^it comes down at (\d+) m\/s, moving sideways at (\d+) m\/s and leaning (\d+) degrees$/, (world, ...how: string[]) => {
  const [down, side, lean] = how.map(Number)
  const { Booster, s } = world.flight
  Object.assign(s, { vy: -down, vx: side, a: (lean * Math.PI) / 180 })
  for (let i = 0; i < 5 && !s.end; i++) Booster.step(s, { aim: null, burn: 0 })
})

Then(/^it has (landed|crashed)$/, (world, result: string) => {
  expect(world.flight.s.end.points > 0).toBe(result === 'landed')
})

Then('it scores {int} points', (world, points: number) => {
  expect(Math.abs(world.flight.s.end.points - points)).toBeLessThanOrEqual(8) // it speeds up a little on the way
})

const loadTiles = () => {
  for (const file of ['menu', 'word-tiles/engine']) window.eval(readFileSync(`public/${file}.js`, 'utf8'))
  return window.eval('Tiles')
}
const across = (word: string, at: number) => [...word].map((letter, i) => ({ at: at + i, letter, blank: false }))

When('a new game of Word Tiles', (world) => {
  world.tiles = loadTiles()
  world.list = world.tiles.words('Acat.Adog.') // cat and dog, as words.txt writes them
  world.match = world.tiles.start('example', 2)
})

When('a game of Word Tiles with CAT through the middle', (world) => {
  world.tiles = loadTiles()
  world.list = world.tiles.words('Acat.Adog.')
  world.match = world.tiles.start('example', 2)
  world.match.players[0].hand = 'CATEEEE'
  world.tiles.play(world.match, across('CAT', 111), world.list)
})

When(/^the player puts (\S+) through the middle$/, (world, word: string) => {
  world.match.players[0].hand = word
  world.turn = world.tiles.play(world.match, across(word, 111), world.list)
})

When('the next player puts DOG in the top corner', (world) => {
  world.match.players[1].hand = 'DOGEEEE'
  world.turn = world.tiles.play(world.match, across('DOG', 0), world.list)
})

Then(/^the turn is (played|refused)$/, (world, result: string) => {
  expect(world.turn.error ? 'refused' : 'played').toBe(result)
})

When('a game of Word Tiles with an empty bag, where one player holds CAT and the other holds Q', (world) => {
  world.tiles = loadTiles()
  world.match = Object.assign(world.tiles.start('example', 2), { bag: '' })
  world.match.players[0].hand = 'CAT'
  world.match.players[1].hand = 'Q'
})

When('the player with CAT plays it', (world) => {
  world.turn = world.tiles.play(world.match, across('CAT', 111), world.tiles.words('Acat.'))
})

Then('the player with Q has lost 10 points to the other', (world) => {
  expect(world.match.players.map(({ score }: { score: number }) => score)).toEqual([world.turn.score + 10, -10])
})

When('{int} turns in a row are passed', (world, turns: number) => {
  for (let i = 0; i < turns; i++) world.tiles.pass(world.match)
})

Then(/^the game is (over|still on)$/, (world, state: string) => {
  expect(world.match.over).toBe(state === 'over')
})

When('two games of Word Tiles for the same day', (world) => {
  const { start } = loadTiles()
  world.pair = [start('word-tiles 2026-12-29', 2), start('word-tiles 2026-12-29', 2)]
})

Then('both start with the same hands and the same bag', (world) => {
  expect(world.pair[0]).toEqual(world.pair[1])
})

When(/^the player who is (next|waiting) pokes, having (not poked yet|poked in this turn|poked in an earlier turn)$/, (world, who: string, before: string) => {
  const seat = who === 'next' ? world.match.turn : 1 - world.match.turn
  const poked = { 'not poked yet': undefined, 'poked in this turn': 3, 'poked in an earlier turn': 1 }[before]
  world.poke = world.tiles.mayPoke(world.match, 3, seat, poked)
})

Then(/^the poke is (sent|refused)$/, (world, result: string) => {
  expect(world.poke ? 'sent' : 'refused').toBe(result)
})

const AT_THE_TABLE = ['host', 'ann']
type World = Parameters<Parameters<typeof When>[1]>[0]
const send = (world: World, id: string, text: string) => {
  const table = (world.players ??= [{ id: 'host' }, { id: 'ann' }, { id: 'watcher' }])
  const chat = world.tiles.say(table, AT_THE_TABLE, id, text)
  if (chat) table.find((p: { id: string }) => p.id === id).data = { chat }
}
const heardAtTheTable = (world: World): string[] => world.tiles.talk(world.players, AT_THE_TABLE).map((m: { text: string }) => m.text)

When(/^(a player|a watcher) sends a message$/, (world, who: string) => {
  send(world, who === 'a player' ? 'ann' : 'watcher', 'hello')
})

Then(/^the players (see|don't see) it$/, (world, result: string) => {
  expect(heardAtTheTable(world)).toEqual(result === 'see' ? ['hello'] : [])
})

When('a player sends a message of {int} letters', (world, letters: number) => {
  send(world, 'ann', 'a'.repeat(letters))
})

Then('the players see its first {int}', (world, letters: number) => {
  expect(heardAtTheTable(world)).toEqual(['a'.repeat(letters)])
})

When('a player sends {int} messages', (world, count: number) => {
  world.sent = count
  for (let i = 1; i <= count; i++) send(world, 'ann', `message ${i}`)
})

Then('the players see the last {int} of them, oldest first', (world, kept: number) => {
  expect(heardAtTheTable(world)).toEqual(Array.from({ length: kept }, (_, i) => `message ${world.sent - kept + i + 1}`))
})

const loadHertz = () => {
  for (const file of ['menu', 'it-hertz/rules']) window.eval(readFileSync(`public/${file}.js`, 'utf8'))
  return window.eval('Hertz')
}

When('a pitch of {int} Hz to remember', (world, pitch: number) => {
  world.pitch = pitch
})

When('the player locks in {int} Hz', (world, guess: number) => {
  world.off = loadHertz().off(world.pitch, guess)
})

Then('they are {int} Hz off', (world, off: number) => {
  expect(world.off).toBe(off)
})

Then('the pitch rates {float}', (world, rating: number) => {
  expect(loadHertz().rate(world.off)).toBe(rating)
})

When('a round has pitches that were 0, 1, 3, 7 and 15 Hz off', (world) => {
  world.score = loadHertz().score([0, 1, 3, 7, 15].map((off) => [440, 440 + off]))
})

Then('the round scores {int}', (world, score: number) => {
  expect(world.score).toBe(score)
})

When(/^two players open the daily pitches of (\S+)$/, (world, day: string) => {
  world.rounds = [1, 2].map(() => loadHertz().daily(day, window.eval('Menu').random))
})

Then('they get the same {int} pitches, with the slider in the same places', (world, pitches: number) => {
  expect(world.rounds[0]).toHaveLength(pitches)
  expect(world.rounds[1]).toEqual(world.rounds[0])
})

When('a round with friends that started {int} seconds ago', (world, ago: number) => {
  const page = readFileSync('public/know-it-all/index.html', 'utf8')
  world.Quiz = window.eval(`${/<script>\s*(\/\* ENGINE[\s\S]*?)<\/script>/.exec(page)![1]};Quiz`)
  world.engine = world.Quiz.createEngine(JSON.parse(/id="content-bank">([\s\S]*?)<\/script>/.exec(page)![1]))
  world.now = 1_000_000
  world.shared = Math.max(0, 150 - ago) * 1000
})

When('a friend comes back to it', (world) => {
  const { create, reduce } = world.engine
  const ready = reduce(create({ names: ['Bob'], cfg: { sp: 150 } }), { type: 'begin' }, world.now)
  world.round = reduce(ready, { type: 'start' }, world.Quiz.startsAt(world.now, world.shared, 150_000))
})

Then('they have {int} seconds to answer', (world, seconds: number) => {
  expect(world.engine.left(world.round, world.now)).toBe(seconds * 1000)
})

Given(/^a visitor who (?:is signed in as "([^"]*)"|isn't signed in)$/, (_, username?: string) => {
  localStorage.clear()
  window.eval(readFileSync('public/theme.js', 'utf8'))
  vi.stubGlobal('fetch', async () => (username ? Response.json({ username }) : Response.json({ error: 'not signed in' }, { status: 401 })))
})

When(/^they open \/players\/me$/, () => {
  cleanup()
  const config = { siteUrl: SITES.production, siteName: 'Example', googleClientId: 'dev' }
  render(createElement(MemoryRouter, { initialEntries: ['/players/me'] }, createElement(App, { config })))
})

Then(/^they see the settings of "([^"]*)"$/, async (_, username: string) => {
  expect(await screen.findByLabelText('Username')).toHaveValue(username)
})

Then("they see Google's sign-in", async () => {
  expect(await screen.findByRole('button', { name: /^Sign in/ })).toBeInTheDocument()
  expect(screen.queryByLabelText('Username')).toBeNull()
})

const dayAgo = (days: number) => {
  const date = new Date()
  date.setDate(date.getDate() - days)
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map((part) => String(part).padStart(2, '0')).join('-')
}

const loadResults = (world: World, signedIn: boolean) => {
  localStorage.clear()
  if (signedIn) localStorage.setItem('games_hub_signed_in', '1')
  world.sent = []
  vi.stubGlobal('fetch', async (url: string) => {
    world.sent.push(url)
    return Response.json({})
  })
  delete window.Leaderboard
  window.eval(readFileSync('public/leaderboard.js', 'utf8'))
}

Given(/^a player who (is|isn't) signed in$/, (world, is: string) => {
  loadResults(world, is === 'is')
})

When(/^they finish (today's|yesterday's) daily$/, async (_, which: string) => {
  const date = dayAgo(which === "today's" ? 0 : 1)
  await window.eval('Leaderboard').daily('letter-rip', date, { guesses: 3 })
})

When('they sign in', async () => {
  localStorage.setItem('games_hub_signed_in', '1')
  await window.eval('Leaderboard').flush()
})

Then('nothing is sent', (world) => {
  expect(world.sent).toEqual([])
})

Then("today's result is sent", (world) => {
  expect(world.sent).toContain(`/api/results/letter-rip/${dayAgo(0)}`)
})

Then('nothing else is sent', (world) => {
  expect(world.sent).toHaveLength(1)
})
