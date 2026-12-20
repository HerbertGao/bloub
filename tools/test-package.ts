import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { checkBundledImages, images } from './assets.ts'

type Tarball = {
  filename: string
  files: { path: string }[]
}

const root = resolve(import.meta.dirname, '..')
const consumer = mkdtempSync(join(tmpdir(), 'bloub-consumer-'))

function run(command: string, ...args: string[]) {
  execFileSync(command, args, {
    cwd: consumer,
    stdio: 'inherit',
  })
}

function pack() {
  // The consumer needs a real local tarball even during npm publish --dry-run.
  const args = ['pack', '--json', '--no-dry-run', '--no-foreground-scripts', '--pack-destination', consumer]

  const output = execFileSync('npm', args, {
    cwd: root,
    encoding: 'utf8',
  })

  const [tarball] = Object.values<Tarball>(JSON.parse(output))

  assert(tarball, 'npm pack returned no tarball')

  const paths = new Set(tarball.files.map((file) => file.path))
  const metadata = ['LICENSE', 'LICENSE-PLUSH.md', 'README.md', 'package.json']
  const entries = ['dist/index.js', 'dist/index.d.ts', 'dist/plush/index.js', 'dist/plush/index.d.ts']

  for (const name of [...metadata, ...entries]) {
    assert(paths.has(name), `Missing ${name}`)
  }

  for (const path of paths) {
    assert(metadata.includes(path) || /^dist\/.*\.(js|d\.ts|webp)$/.test(path), `Unexpected ${path}`)
  }

  for (const image of images) {
    assert(paths.has(`dist/plush/assets/${image}`), `Missing packaged ${image}`)
  }

  return tarball
}

function installedVersion(name: string): string {
  const path = join(root, 'node_modules', name, 'package.json')

  return JSON.parse(readFileSync(path, 'utf8')).version
}

function install(filename: string) {
  cpSync(join(root, 'tests'), consumer, {
    recursive: true,
  })

  const tools = ['@types/react', '@types/react-dom', 'typescript', 'vite']

  const manifest = {
    private: true,
    type: 'module',
    dependencies: {
      '@meowsora/bloub': `file:./${filename}`,
      react: installedVersion('react'),
      'react-dom': installedVersion('react-dom'),
    },
    devDependencies: Object.fromEntries(tools.map((name) => [name, installedVersion(name)])),
  }

  writeFileSync(join(consumer, 'package.json'), JSON.stringify(manifest))
  run('pnpm', 'install', '--ignore-scripts')
}

function checkBrowserBuild(entry: 'flat' | 'plush') {
  cpSync(join(consumer, `${entry}.tsx`), join(consumer, 'main.tsx'))
  run('pnpm', 'exec', 'vite', 'build', '--logLevel', 'warn')

  const folder = join(consumer, 'dist/assets')
  const files = readdirSync(folder)
  const scripts = files.filter((file) => file.endsWith('.js'))

  assert(scripts.length > 0, `No JavaScript emitted for ${entry}`)

  if (entry === 'plush') {
    return checkBundledImages(files)
  }

  assert(!files.some((name) => name.endsWith('.webp')), 'Flat entry pulls in images')

  for (const file of scripts) {
    const code = readFileSync(join(folder, file), 'utf8')

    assert(!/\.webp|plush|data:image/i.test(code), 'Flat entry pulls in plush code or images')
  }
}

try {
  const packed = pack()

  install(packed.filename)

  const installed = join(consumer, 'node_modules/@meowsora/bloub')
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  assert.equal(manifest.license, 'MIT AND PolyForm-Noncommercial-1.0.0')

  for (const file of ['LICENSE', 'LICENSE-PLUSH.md']) {
    assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(root, file)), file)
  }

  const clients = packed.files
    .map((file) => file.path)
    .filter(
      (path) =>
        path.endsWith('.js') && /^['"]use client['"]/.test(readFileSync(join(installed, path), 'utf8')),
    )
    .sort()

  assert.deepEqual(clients, ['dist/components/BloubBot.js', 'dist/components/PlushBot.js'])

  run('pnpm', 'exec', 'tsc', '--noEmit', 'false', '--outDir', 'compiled')
  run('pnpm', 'exec', 'tsc', '--module', 'Preserve')
  run('node', 'compiled/runtime.js')

  checkBrowserBuild('flat')
  checkBrowserBuild('plush')

  console.log(`Verified both package entries and ${images.length} WebP images.`)
} finally {
  rmSync(consumer, {
    recursive: true,
    force: true,
  })
}
