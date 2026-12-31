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

  it('keeps player pages out of search results', async () => {
    expect((await get('https://example.com/players/otter')).headers.get('X-Robots-Tag')).toBe('noindex')
    expect((await get('https://example.com/')).headers.get('X-Robots-Tag')).toBeNull()
    expect((await get('https://example.com/leaderboards/tetris')).headers.get('X-Robots-Tag')).toBe('noindex')
  })

  it('treats a deployment without a config as not production', async () => {
    const response = await get('https://example.com/', env(null))
    expect(response.status).toBe(200)
    expect(response.headers.get('X-Robots-Tag')).toBe('noindex')
  })
})

describe('the backend', () => {
  const BACKEND = 'https://backend.example.run.app'
  const originalFetch = globalThis.fetch
  let sent: Request[]

  const deployed = async (allowed = true) => {
    const pair = (await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair
    const der = Buffer.from(await crypto.subtle.exportKey('pkcs8', pair.privateKey)).toString('base64')
    return {
      ...env({ siteUrl: 'https://example.com', backendUrl: BACKEND }),
      GCP_INVOKER_KEY: JSON.stringify({ client_email: 'worker@example.com', private_key_id: 'k', private_key: `-----BEGIN PRIVATE KEY-----\n${der}\n-----END PRIVATE KEY-----\n` }),
      IP_LIMITER: { limit: vi.fn(async () => ({ success: allowed })) },
    }
  }

  beforeEach(() => {
    sent = []
    globalThis.fetch = (async (input: Request | string, init?: RequestInit) => {
      const request = new Request(input, init)
      sent.push(request)
      if (request.url === 'https://oauth2.googleapis.com/token') return Response.json({ id_token: 'signed' })
      return new Response('{}', { headers: { 'Set-Cookie': 'session=abc; HttpOnly' } })
    }) as typeof fetch
  })
  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('gets everything under /api but the rooms, signed, with the cookie both ways', async () => {
    const e = await deployed()
    const call = () => worker.fetch(new Request('https://example.com/api/users/me?x=1', { headers: { Cookie: 'session=abc', 'X-Serverless-Authorization': 'forged' } }), e)
    const response: Response = await call()
    await call()

    expect(sent.map((request) => request.url)).toEqual(['https://oauth2.googleapis.com/token', `${BACKEND}/users/me?x=1`, `${BACKEND}/users/me?x=1`])
    const assertion = new URLSearchParams(await sent[0].text()).get('assertion')!
    expect(JSON.parse(atob(assertion.split('.')[1]))).toMatchObject({ iss: 'worker@example.com', target_audience: BACKEND })
    expect(sent[1].headers.get('X-Serverless-Authorization')).toBe('Bearer signed')
    expect(sent[1].headers.get('Cookie')).toBe('session=abc')
    expect(response.headers.get('Set-Cookie')).toContain('session=abc')
  })

  it('never hears from an address over its limit', async () => {
    const response: Response = await worker.fetch(new Request('https://example.com/api/users/me'), await deployed(false))
    expect(response.status).toBe(429)
    expect(sent).toEqual([])
  })

  it('answers 404 where there is none, as in production', async () => {
    expect((await get('https://example.com/api/users/me')).status).toBe(404)
    expect(sent).toEqual([])
  })

  it('answers 502 when it is unreachable', async () => {
    globalThis.fetch = async () => {
      throw new Error('no route')
    }
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const response: Response = await worker.fetch(new Request('https://example.com/api/users/me'), { ...(await deployed()), GCP_INVOKER_KEY: '{}' })
    expect(response.status).toBe(502)
  })
})
