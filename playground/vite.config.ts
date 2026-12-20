import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { resolve } from './resolve.js'

const config = defineConfig({
  resolve,
  plugins: [react()],
})

export default config
