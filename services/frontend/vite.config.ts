/// <reference types="vitest/config" />
import { existsSync } from 'node:fs'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { quickpickle } from 'quickpickle'

// Cloudflare serves public/<game>/index.html at /<game>/. The dev server would answer with the hub.
const gamePages: Plugin = {
  name: 'game-pages',
  configureServer(server) {
    server.middlewares.use((request, _response, next) => {
      const slug = /^\/([a-z0-9-]+)\/(?:\?|$)/.exec(request.url ?? '')?.[1]
      if (slug && existsSync(`public/${slug}/index.html`)) request.url = `/${slug}/index.html`
      next()
    })
  },
}

export default defineConfig({
  // The relay that `moon run :dev` also starts (services/realtime/dev.js).
  server: { proxy: { '/api/rooms': { target: 'http://localhost:8787', ws: true } } },
  plugins: [react(), gamePages],
  test: {
    environment: 'jsdom',
    globals: true,
    projects: [
      { extends: true, test: { name: 'unit', setupFiles: ['./src/setupTests.ts'] } },
      {
        extends: true,
        // No tag may switch a scenario off (docs/decisions/0006-behaviour-contract.md). An empty list would keep the defaults.
        plugins: [quickpickle({ todoTags: '', skipTags: '', failTags: '', softFailTags: '' })],
        test: {
          name: 'features',
          include: ['features/**/*.feature'],
          setupFiles: ['./src/setupTests.ts', './features/steps.ts'],
          // Its build imports a path Node can't resolve and Vite can.
          server: { deps: { inline: ['quickpickle'] } },
        },
      },
    ],
  },
})
