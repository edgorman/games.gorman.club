import { existsSync, readFileSync } from 'node:fs'
import games from '../games.json'

const originalFetch = globalThis.fetch
let site: object

const load = async (header: string) => {
  document.body.innerHTML = header
  window.eval(readFileSync('public/header.js', 'utf8'))
  await new Promise((done) => setTimeout(done))
}
const press = (name: string) => [...document.querySelectorAll('button')].find((b) => (b.getAttribute('aria-label') ?? b.textContent) === name)!.click()

beforeEach(() => {
  localStorage.clear()
  site = { googleClientId: 'dev' }
  globalThis.fetch = (async () => Response.json(site)) as typeof fetch
})
afterEach(() => {
  globalThis.fetch = originalFetch
  document.head.innerHTML = document.body.innerHTML = ''
})

const HEADER = '<header><button aria-label="Your stats">s</button><button data-more aria-label="Turn sound off"></button><button data-more aria-label="Use light mode"></button></header>'

// First, as each load leaves its observer watching the page.
it('shows no avatar where the site has none', async () => {
  site = {}
  await load(HEADER)
  expect(document.querySelector('.hd-me')).toBeNull()
})

it("puts the marked buttons behind ⋯, which presses the game's own", async () => {
  await load(HEADER)
  const pressed = vi.fn()
  document.querySelector('[aria-label="Use light mode"]')!.addEventListener('click', pressed)
  press('Sound, light or dark, and help')
  expect([...document.querySelectorAll('.hd-menu button')].map((b) => b.textContent)).toEqual(['Turn sound off', 'Use light mode'])
  document.querySelectorAll<HTMLButtonElement>('.hd-menu button')[1].click()
  expect(pressed).toHaveBeenCalled()
  expect(document.querySelector('.hd-menu')).toBeNull()
})

it("shows the player's first letter where the site has accounts", async () => {
  localStorage.setItem('games_hub_signed_in', '1')
  localStorage.setItem('games_hub_name', 'otter')
  await load(HEADER)
  expect(document.querySelector('[aria-label="Your page"]')!.textContent).toBe('o')
})

it('is loaded by every game', () => {
  for (const { slug } of games) {
    const path = `public/${slug}/index.html`
    if (existsSync(path)) expect(readFileSync(path, 'utf8'), slug).toContain('<script src="/header.js"></script>')
  }
})
