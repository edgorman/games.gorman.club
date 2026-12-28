import { quickpickle } from 'quickpickle'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  // No tag may switch a scenario off (docs/decisions/0006-behaviour-contract.md). An empty list would keep the defaults.
  plugins: [quickpickle({ todoTags: '', skipTags: '', failTags: '', softFailTags: '' })],
  test: {
    include: ['features/**/*.feature'],
    setupFiles: ['./features/steps.js'],
    server: { deps: { inline: ['quickpickle'] } },
  },
})
