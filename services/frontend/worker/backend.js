const TOKEN_URL = 'https://oauth2.googleapis.com/token'
// Ask for the next token this long before the current one expires.
const TOKEN_MARGIN_MS = 5 * 60 * 1000

// The browser reaches the backend only through here: on the site's own origin, so there is no CORS and the
// session is an HttpOnly cookie, limited per address, and signed, because Cloud Run admits nobody else
// (docs/decisions/0009-backend.md).
export async function backend(request, env, url, backendUrl) {
  if (!backendUrl) return Response.json({ error: 'not found' }, { status: 404 })

  const address = request.headers.get('CF-Connecting-IP') ?? 'unknown'
  if (!(await env.IP_LIMITER.limit({ key: `${url.hostname}:${address}` })).success) {
    return Response.json({ error: 'too many requests' }, { status: 429, headers: { 'Retry-After': '60' } })
  }

  try {
    const forwarded = new Request(backendUrl + url.pathname.slice('/api'.length) + url.search, request)
    // Cloud Run checks this header and leaves Authorization to the app.
    forwarded.headers.set('X-Serverless-Authorization', `Bearer ${await invokerToken(env.GCP_INVOKER_KEY, backendUrl)}`)
    return await fetch(forwarded)
  } catch (e) {
    console.error(`Backend unreachable: ${e instanceof Error ? e.message : e}`)
    return Response.json({ error: 'Something went wrong. Try again.' }, { status: 502 })
  }
}

const tokens = new Map()

async function invokerToken(keyJson, audience) {
  const cached = tokens.get(audience)
  if (cached && cached.expiresAt - TOKEN_MARGIN_MS > Date.now()) return cached.token

  const key = JSON.parse(keyJson)
  const now = Math.floor(Date.now() / 1000)
  const assertion = await signJwt(key, {
    iss: key.client_email,
    sub: key.client_email,
    aud: TOKEN_URL,
    target_audience: audience,
    iat: now,
    exp: now + 3600,
  })
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
  })
  if (!response.ok) throw new Error(`the token exchange answered ${response.status}`)
  const { id_token: token } = await response.json()
  tokens.set(audience, { token, expiresAt: (now + 3600) * 1000 })
  return token
}

async function signJwt(key, claims) {
  const encode = (value) => base64url(new TextEncoder().encode(JSON.stringify(value)))
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT', kid: key.private_key_id })}.${encode(claims)}`
  const der = Uint8Array.from(atob(key.private_key.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0))
  const signer = await crypto.subtle.importKey('pkcs8', der, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', signer, new TextEncoder().encode(unsigned))
  return `${unsigned}.${base64url(new Uint8Array(signature))}`
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
