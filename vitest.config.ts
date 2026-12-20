import { defineConfig } from 'vitest/config'
import { resolve } from './playground/resolve.js'

const config = defineConfig({
  resolve,
})

export default config
