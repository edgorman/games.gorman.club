import { readFileSync } from 'node:fs'
import { Given, Then, When } from 'quickpickle'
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

Given('a game that has opened to its menu', (world) => {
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
