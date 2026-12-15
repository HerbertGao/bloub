import { cpSync } from 'node:fs'
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// Keep WebP files external during this build. Remove the ignore marker so consumers can bundle them.
export const plushAssets = (copyAssets: boolean): Plugin => ({
  name: 'bloub:plush-assets',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/plush/assets.ts')) return null
    return { code: code.replaceAll('new URL(', 'new URL(/* @vite-ignore */ '), map: null }
  },
  renderChunk(code) {
    if (!code.includes('@vite-ignore')) return null
    return {
      code: code.replace(/\/\*\s*@vite-ignore\s*\*\/\s*/g, '').replace(/^\/\/ @vite-ignore.*\n/m, ''),
      map: null,
    }
  },
  writeBundle({ dir }) {
    if (!copyAssets) return
    cpSync(fileURLToPath(new URL('./src/plush/assets', import.meta.url)), `${dir}/assets`, {
      recursive: true,
      filter: (f) => !/\.(png|json)$/.test(f),
    })
  },
})

export default defineConfig({
  publicDir: false,
  plugins: [react(), plushAssets(true)],
  build: {
    outDir: 'dist/package',
    minify: 'oxc',
    lib: {
      entry: { index: 'src/index.ts', plush: 'src/plush/index.ts' },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    rollupOptions: {
      external: [/^react(?:\/|$)/, /^react-dom(?:\/|$)/],
      output: { chunkFileNames: 'chunks/[name]-[hash].js' },
    },
  },
})
