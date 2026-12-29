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

// Deployed, the deploy writes this file. "dev" is the client id that signs in without Google.
const devConfig: Plugin = {
  name: 'dev-config',
  configureServer(server) {
    server.middlewares.use('/config.json', (_request, response) => {
      response.setHeader('Content-Type', 'application/json')
      response.end(JSON.stringify({ googleClientId: process.env.GOOGLE_CLIENT_ID || 'dev' }))
    })
  },
}

export default defineConfig({
  // The relay and the backend that `moon run :dev` also starts, with paths as worker/index.js sends them.
  server: {
    proxy: {
      '/api/rooms': { target: 'http://localhost:8787', ws: true },
      '/api': { target: 'http://localhost:8080', rewrite: (path) => path.replace(/^\/api/, '') },
    },
  },
  plugins: [react(), gamePages, devConfig],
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
