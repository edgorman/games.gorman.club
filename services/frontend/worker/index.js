import games from '../src/games.json'

const PAGES = ['/', ...games.filter((game) => game.live).map((game) => `/${game.slug}/`)]

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const siteUrl = await readSiteUrl(env, url)
    const prod = !!siteUrl && url.hostname === new URL(siteUrl).hostname
    const response = await route(request, env, url, siteUrl || url.origin, prod)
    if (prod) return response
    const marked = new Response(response.body, response)
    marked.headers.set('X-Robots-Tag', 'noindex')
    return marked
  },
}

async function route(request, env, url, siteUrl, prod) {
  if (url.pathname === '/robots.txt') {
    const body = prod ? `User-agent: *\nAllow: /\nSitemap: ${siteUrl}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'
    return new Response(body, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
  }
  if (url.pathname === '/sitemap.xml') return sitemap(siteUrl)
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

async function readSiteUrl(env, url) {
  try {
    const response = await env.ASSETS.fetch(new URL('/config.json', url))
    const { siteUrl } = await response.json()
    return typeof siteUrl === 'string' ? siteUrl.replace(/\/$/, '') : ''
  } catch {
    return ''
  }
}
