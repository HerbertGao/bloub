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

// Ship textures once per installation and retain the original React asset path.
if (name === 'react' || name === 'vue') {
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

if (name === 'react') {
  copyFileSync(resolve(root, 'README.md'), 'README.md')
}
