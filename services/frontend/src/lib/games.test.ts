import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { DEFAULT_SITE_NAME } from './config'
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

  it('titles every page with the name in games.json, then the site name', () => {
    for (const { slug, title } of games.filter((game) => game.live)) {
      expect(readFileSync(`public/${slug}/index.html`, 'utf8')).toContain(`<title>${title} · ${DEFAULT_SITE_NAME}</title>`)
    }
  })

  it('has every page that shows stats use the shared code, not a copy of its own', () => {
    for (const slug of readdirSync('public').filter(page)) {
      const html = readFileSync(`public/${slug}/index.html`, 'utf8')
      expect(html).not.toContain('Results = (')
      if (!html.includes('Results.')) continue
      expect(html).toContain('<script src="/results.js"></script>')
      expect(html).toContain('<link rel="stylesheet" href="/results.css">')
    }
  })

  it('has every page name its help button the same way', () => {
    for (const slug of readdirSync('public').filter(page)) {
      expect(readFileSync(`public/${slug}/index.html`, 'utf8')).toContain('aria-label="Help and keyboard shortcuts" title="Help (?)"')
    }
  })

  it('has every game open to the shared menu', () => {
    const noMenu = ['jigsaw', 'room-demo'] // a tool, and a page for trying rooms out
    for (const slug of readdirSync('public').filter(page).filter((s) => !noMenu.includes(s))) {
      const html = readFileSync(`public/${slug}/index.html`, 'utf8')
      expect(html, slug).toMatch(/<script src="\/menu\.js"( data-page)?><\/script>/)
      expect(html, slug).toContain('<link rel="stylesheet" href="/menu.css">')
      expect(html, slug).toContain('<template id="menu-art">')
      expect(html, slug).toMatch(/\bMenu(\.page)?\(/)
    }
  })

  it('has every game with a daily, and no other, tell the menu when it is done', () => {
    for (const { slug, daily } of games) {
      expect(/^ +done: .+,$/m.test(readFileSync(`public/${slug}/index.html`, 'utf8')), slug).toBe(daily ?? false)
    }
  })

  it('gives every game its own Content-Security-Policy', () => {
    const headers = readFileSync('public/_headers', 'utf8')
    for (const { slug } of games) expect(headers).toMatch(new RegExp(`^/${slug}/\\*\\n  ! Content-Security-Policy\\n  Content-Security-Policy: `, 'm'))
  })
})
