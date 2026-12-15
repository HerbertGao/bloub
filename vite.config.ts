import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const config = defineConfig({
  root: process.env.VITEST ? '.' : 'playground',
  plugins: [react()],
  server: {
    port: 5190,
  },
  build: {
    outDir: '../dist/playground',
    emptyOutDir: true,
    assetsInlineLimit: 0,
  },
})

export default config
