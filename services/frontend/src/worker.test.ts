/**
 * @vitest-environment node
 */
// @ts-expect-error -- plain JS with no declarations
import worker from '../worker/index.js'
import { games } from './lib/games'

const SHELL = '<!doctype html><title>Example</title>'

function env(config: object | null = { siteUrl: 'https://example.com' }) {
  return {
    ASSETS: {
      fetch: async (input: Request | URL) => {
        const path = new URL(input instanceof Request ? input.url : input).pathname
        if (path === '/config.json' && config) return Response.json(config)
        return new Response(SHELL, { headers: { 'Content-Security-Policy': "default-src 'self'" } })
      },
    },
  }
}

const get = (url: string, e = env()): Promise<Response> => worker.fetch(new Request(url), e)

describe('worker', () => {
  it('serves static files with their own headers', async () => {
    const response = await get('https://example.com/solitaire/')
    expect(await response.text()).toBe(SHELL)
    expect(response.headers.get('Content-Security-Policy')).toBe("default-src 'self'")
  })

  it('sends the old address of a renamed game to the new one, puzzle links included', async () => {
    for (const [from, to] of [['/crossword/', '/crossy-mccrossword/'], ['/golf', '/fairway-finder/'], ['/sudoku', '/number-nook/'], ['/sudoku/', '/number-nook/'], ['/sudoku/?p=a1b&t=90', '/number-nook/?p=a1b&t=90']]) {
      const response = await get(`https://example.com${from}`)
      expect(response.status).toBe(301)
      expect(response.headers.get('Location')).toBe(`https://example.com${to}`)
    }
  })

  it('names the sitemap in robots.txt', async () => {
    const response = await get('https://example.com/robots.txt')
    expect(await response.text()).toBe('User-agent: *\nAllow: /\nSitemap: https://example.com/sitemap.xml\n')
  })

  it('lists the hub and only the live games in the sitemap', async () => {
    const response = await get('https://example.com/sitemap.xml')
    expect(response.headers.get('Content-Type')).toContain('application/xml')
    const listed = [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map(([, loc]) => loc)
    const live = games.filter((game) => game.live && !game.stagingOnly).map((game) => `https://example.com/${game.slug}/`)
    expect(listed).toEqual(['https://example.com/', ...live])
  })

  it('treats a deployment without a config as not production', async () => {
    const response = await get('https://example.com/', env(null))
    expect(response.status).toBe(200)
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex')
  })
})
