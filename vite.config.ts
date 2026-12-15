import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  root: 'playground',
  plugins: [react()],
  server: { port: 5190 },
  build: { outDir: '../dist/playground', emptyOutDir: true, assetsInlineLimit: 0 },
})
