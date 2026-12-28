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
