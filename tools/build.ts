import { execSync } from 'node:child_process'
import { copyFileSync, mkdirSync, rmSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { checkManifest, images, source } from './assets.ts'

const root = resolve(import.meta.dirname, '..')
const output = join(root, 'dist/package')
const assets = join(output, 'plush/assets')

checkManifest()

rmSync(output, {
  recursive: true,
  force: true,
})

execSync('tsc -p tsconfig.lib.json', {
  cwd: root,
  stdio: 'inherit',
})

mkdirSync(assets, {
  recursive: true,
})

for (const image of images) {
  copyFileSync(join(source, image), join(assets, image))
}
