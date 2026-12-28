import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { games } from './games'

const page = (slug: string) => existsSync(`public/${slug}/index.html`)

describe('games', () => {
  it('has a page in public/ for every live game, and lists every page as live', () => {
    const pages = readdirSync('public').filter(page)
    expect(games.filter((game) => game.live).map((game) => game.slug).sort()).toEqual(pages.sort())
  })

  it('has every page load the shared theme and link back to the hub', () => {
    for (const slug of readdirSync('public').filter(page)) {
      const html = readFileSync(`public/${slug}/index.html`, 'utf8')
      expect(html).toContain('<script src="/theme.js"></script>')
      expect(html).toMatch(/<a [^>]*href="\/" aria-label="All games"/)
    }
  })

  it('gives every game its own Content-Security-Policy', () => {
    const headers = readFileSync('public/_headers', 'utf8')
    for (const { slug } of games) expect(headers).toMatch(new RegExp(`^/${slug}/\\*\\n  ! Content-Security-Policy\\n  Content-Security-Policy: `, 'm'))
  })
})
