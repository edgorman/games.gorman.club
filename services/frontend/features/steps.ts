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
