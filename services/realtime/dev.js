import { start } from './local.js'

// services/frontend/vite.config.ts sends /api/rooms here.
const relay = start({ port: 8787, bindings: { ENVIRONMENT: 'stag' } })
console.log(`Relay on ${await relay.ready}`)
