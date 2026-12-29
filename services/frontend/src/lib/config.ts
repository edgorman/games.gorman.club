export interface RuntimeConfig {
  version?: string
  environment?: string
  siteUrl: string
  siteName: string
  githubRepo?: string
  /** Google's sign-in client. Without one there are no accounts, as in production for now. */
  googleClientId?: string
}

export const DEFAULT_SITE_NAME = 'Gorman Club Games'

function nonEmpty(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined
}

export async function resolveConfig(fetchImpl: typeof fetch = fetch): Promise<RuntimeConfig> {
  let config: Record<string, unknown> = {}
  try {
    const response = await fetchImpl('/config.json')
    if (response.ok) config = (await response.json()) as Record<string, unknown>
  } catch {
  }
  return {
    version: nonEmpty(config.version),
    environment: nonEmpty(config.environment),
    siteUrl: nonEmpty(config.siteUrl) ?? window.location.origin,
    siteName: nonEmpty(config.siteName) ?? DEFAULT_SITE_NAME,
    githubRepo: nonEmpty(config.githubRepo),
    googleClientId: nonEmpty(config.googleClientId),
  }
}
