import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { convertV4MiniflareOptions, Miniflare } from 'miniflare'

const root = fileURLToPath(new URL('./worker/', import.meta.url))
const files = ['index.js', ...readdirSync(root).filter((file) => file !== 'index.js')]

/** The relay in Cloudflare's own runtime, on this machine. */
export const start = (options) =>
  new Miniflare(
    convertV4MiniflareOptions({
      name: 'relay',
      modules: files.map((file) => ({ type: 'ESModule', path: root + file })),
      modulesRoot: root,
      compatibilityDate: '2026-11-01',
      durableObjects: {
        LOBBY: { className: 'Lobby', useSQLite: true },
        ROOM: { className: 'Room', useSQLite: true },
      },
      ...options,
    }),
  )
