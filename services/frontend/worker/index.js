import games from '../src/games.json'

const PAGES = ['/', ...games.filter((game) => game.live && !game.stagingOnly).map((game) => `/${game.slug}/`)]
const STAGING_ONLY = games.filter((game) => game.stagingOnly).map((game) => `/${game.slug}`)
// Old addresses that links and bookmarks still use.
const RENAMED = { sudoku: 'number-nook' }

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    // Passed on untouched: a WebSocket's answer can't be copied to add a header.
    if (url.pathname === '/api/rooms' || url.pathname.startsWith('/api/rooms/')) return env.REALTIME.fetch(request)
    const { siteUrl, environment } = await readConfig(env, url)
    const prod = !!siteUrl && url.hostname === new URL(siteUrl).hostname
    const response = await route(request, env, url, siteUrl || url.origin, prod, environment)
    if (prod) return response
    const marked = new Response(response.body, response)
    marked.headers.set('X-Robots-Tag', 'noindex')
    return marked
  },
}

async function route(request, env, url, siteUrl, prod, environment) {
  if (url.pathname === '/robots.txt') {
    const body = prod ? `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'
    return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }
  if (url.pathname === '/sitemap.xml') return sitemap(siteUrl)
  const [, slug, rest = '/'] = /^\/([^/]+)(\/.*)?$/.exec(url.pathname) ?? []
  if (Object.hasOwn(RENAMED, slug)) return Response.redirect(new URL(`/${RENAMED[slug]}${rest}${url.search}`, url), 301)
  // The hub answers instead, and its router says the page isn't found.
  if (environment === 'production' && STAGING_ONLY.some((path) => url.pathname === path || url.pathname.startsWith(`${path}/`))) {
    return env.ASSETS.fetch(new Request(new URL('/', url), request))
  }
  return env.ASSETS.fetch(request)
}

function sitemap(siteUrl) {
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...PAGES.map((path) => `  <url><loc>${siteUrl}${path}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n')
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' },
  })
}

async function readConfig(env, url) {
  try {
    const response = await env.ASSETS.fetch(new URL('/config.json', url))
    const { siteUrl, environment } = await response.json()
    return { siteUrl: typeof siteUrl === 'string' ? siteUrl.replace(/\/$/, '') : '', environment }
  } catch {
    return { siteUrl: '' }
  }
}
