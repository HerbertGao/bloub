import { svelte } from '@sveltejs/vite-plugin-svelte'
import { defineConfig } from 'vitest/config'
import { resolve } from './playground/resolve.js'

const config = defineConfig({
  plugins: [svelte({ configFile: false })],
  resolve: {
    ...resolve,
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
