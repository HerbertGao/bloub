import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'

const config = defineConfig({
  plugins: [solid()],
})

export default config
