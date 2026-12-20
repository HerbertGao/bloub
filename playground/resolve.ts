import { fileURLToPath } from 'node:url'

// Source builds share the same texture manifest. Each packed adapter resolves
// the private import to the manifest beside its own WebP files.
const resolve = {
  tsconfigPaths: true,
  alias: {
    '#textures': fileURLToPath(new URL('../packages/plush/src/assets.ts', import.meta.url)),
  },
}

export { resolve }
