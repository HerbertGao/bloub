import { fileURLToPath } from 'node:url'
import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'
import { resolve } from './playground/resolve.js'

const config = defineConfig({
  plugins: [svelte({ configFile: false })],
  resolve: {
    ...resolve,
    // Vite applies tsconfig paths to TypeScript importers, but not to .svelte files.
    alias: {
      ...resolve.alias,
      '@meowsora/bloub-core/internal/dom': fileURLToPath(
        new URL('./packages/core/src/runtime/dom.ts', import.meta.url),
      ),
      '@meowsora/bloub-plush/internal/dom': fileURLToPath(
        new URL('./packages/plush/src/dom.ts', import.meta.url),
      ),
    },
    conditions: ['browser', 'development', 'module'],
  },
  test: {
    server: {
      deps: {
        inline: ['solid-js', '@solidjs/web', '@solidjs/signals', 'svelte'],
      },
    },
  },
})

export default config
