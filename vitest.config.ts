import { defineConfig } from 'vitest/config'
import { resolve } from './playground/resolve.js'

const config = defineConfig({
  resolve: {
    ...resolve,
    conditions: ['browser', 'development', 'module'],
  },
  test: {
    server: {
      deps: {
        inline: ['solid-js', '@solidjs/web', '@solidjs/signals'],
      },
    },
  },
})

export default config
