import { readFileSync } from 'node:fs'
import { Then, When } from 'quickpickle'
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

const loadBots = () => {
  window.eval(readFileSync('public/golf/bots.js', 'utf8'))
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

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
const weatherOn = (month: string, course: number) => {
  window.eval(readFileSync('public/golf/weather.js', 'utf8'))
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
