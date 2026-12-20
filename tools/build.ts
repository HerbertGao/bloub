import { execFileSync } from 'node:child_process'
import { copyFileSync, cpSync, mkdirSync, rmSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { checkManifest, source } from './assets.ts'

const root = resolve(import.meta.dirname, '..')
const name = basename(process.cwd())
const output = resolve('dist')

checkManifest()
rmSync(output, {
  recursive: true,
  force: true,
})

// Each adapter resolves its textures relative to its own plush entry.
if (name === 'vanilla' || name === 'react' || name === 'vue') {
  const plush = resolve(output, 'plush')
  mkdirSync(plush, {
    recursive: true,
  })

  for (const file of ['assets.js', 'assets.d.ts']) {
    copyFileSync(resolve(root, 'packages/plush/dist', file), resolve(plush, file))
  }

  cpSync(source, resolve(plush, 'assets'), {
    recursive: true,
  })
}

execFileSync('tsc', ['-p', 'tsconfig.lib.json'], {
  stdio: 'inherit',
})

for (const file of ['LICENSE', 'LICENSE-PLUSH.md']) {
  copyFileSync(resolve(root, file), file)
}

if (name === 'vanilla') {
  copyFileSync(resolve(root, 'README.md'), 'README.md')

  // Direct browser imports must resolve without a bundler or an import map.
  const { rolldown } = await import('rolldown')
  const bundle = await rolldown({
    input: {
      browser: resolve(output, 'index.js'),
      'plush/browser': resolve(output, 'plush/index.js'),
    },
    platform: 'browser',
  })

  try {
    await bundle.write({
      dir: output,
      format: 'es',
      minify: true,
    })
  } finally {
    await bundle.close()
  }
}
