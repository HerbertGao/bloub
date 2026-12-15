import { readdirSync, readFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

// Keep WebP files external during this build. Remove the ignore marker so consumers can bundle them.
const plushAssets: Plugin = {
  name: 'bloub:plush-assets',
  apply: 'build',
  enforce: 'pre',
  transform(code, id) {
    if (!id.endsWith('/src/plush/assets.ts')) return null
    return {
      code: code.replaceAll('new URL(', 'new URL(/* @vite-ignore */ '),
      map: null,
    }
  },
  renderChunk(code) {
    if (!code.includes('@vite-ignore')) return null
    return {
      code: code.replace(/\/\*\s*@vite-ignore\s*\*\/\s*/g, '').replace(/^\/\/ @vite-ignore.*\n/m, ''),
      map: null,
    }
  },
  generateBundle() {
    const assets = new URL('./src/plush/assets/', import.meta.url)
    for (const name of readdirSync(assets)) {
      if (!name.endsWith('.webp')) continue
      const source = readFileSync(new URL(name, assets))
      this.emitFile({
        type: 'asset',
        fileName: `assets/${name}`,
        source,
      })
    }
  },
}

const config = defineConfig({
  publicDir: false,
  plugins: [plushAssets],
  build: {
    outDir: 'dist/package',
    minify: 'oxc',
    lib: {
      entry: {
        index: 'src/index.ts',
        plush: 'src/plush/index.ts',
      },
      formats: ['es'],
      fileName: (_format, name) => `${name}.js`,
    },
    rolldownOptions: {
      external: [/^react(?:\/|$)/],
      output: {
        chunkFileNames: 'chunks/[name]-[hash].js',
      },
    },
  },
})

export default config
