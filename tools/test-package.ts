import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { checkRendering } from './browser.ts'
import type { Archive } from './publish.ts'
import pkg from '../package.json' with { type: 'json' }
import { checkBundledImages, images } from './assets.ts'

type Framework = keyof typeof consumers

interface Tarball extends Archive {
  files: { path: string }[]
  manifest: {
    license: string
    dependencies?: Record<string, string>
    peerDependencies?: Record<string, string>
  }
}

const consumers = {
  vanilla: {
    peers: [],
    tools: [],
  },
  react: {
    peers: ['react'],
    tools: ['react-dom', '@types/react', '@types/react-dom'],
  },
  vue: {
    peers: ['vue'],
    tools: [],
  },
  solid: {
    peers: ['solid-js', '@solidjs/web'],
    tools: ['@solidjs/vite-plugin'],
  },
  svelte: {
    peers: ['svelte'],
    tools: ['@sveltejs/vite-plugin-svelte', '@sveltejs/ts-content-mapper', 'svelte-check'],
  },
}

const minimumReleaseAgeExclude = JSON.parse(
  execFileSync('pnpm', ['config', 'get', 'minimumReleaseAgeExclude', '--json'], { encoding: 'utf8' }) ||
    '[]',
)

const root = resolve(import.meta.dirname, '..')
const archives = join(root, 'dist/packages')
const workspace = mkdtempSync(join(tmpdir(), 'bloub-consumer-'))

function run(consumer: string, command: string, ...args: string[]) {
  execFileSync(command, args, {
    cwd: consumer,
    stdio: 'inherit',
  })
}

function packWorkspace(): Tarball[] {
  rmSync(archives, { recursive: true, force: true })
  mkdirSync(archives, { recursive: true })
  const output = execFileSync(
    'pnpm',
    [
      '--filter',
      './packages/*',
      '-r',
      'pack',
      '--ignore-scripts',
      '--json',
      '--pack-destination',
      archives,
    ],
    { cwd: root, encoding: 'utf8' },
  )

  return JSON.parse(output)
}

function checkArchive(tarballs: Tarball[], name: Framework | 'core' | 'plush') {
  const id = name === 'vanilla' ? '@meowsora/bloub' : '@meowsora/bloub-' + name
  const tarball = tarballs.find((item) => item.name === id)
  assert(tarball, `Missing archive for ${id}`)
  const { filename, manifest, files, version } = tarball
  run(root, 'publint', filename, '--strict')
  run(root, 'attw', '--profile', 'esm-only', filename)

  const adapter = name !== 'core' && name !== 'plush'
  const deps = name === 'core' ? [] : ['@meowsora/bloub-core']
  if (adapter) {
    deps.push('@meowsora/bloub-plush')
  }

  assert.equal(version, pkg.version)
  assert.equal(manifest.license, name === 'core' ? 'MIT' : 'MIT AND PolyForm-Noncommercial-1.0.0')
  assert.deepEqual(manifest.dependencies ?? {}, Object.fromEntries(deps.map((dep) => [dep, version])))
  assert.deepEqual(
    new Set(Object.keys(manifest.peerDependencies ?? {})),
    new Set(adapter ? consumers[name].peers : []),
  )
  const paths = files.map((file) => file.path)
  assert(paths.includes('README.md'), `Missing README for ${id}`)
  assert.deepEqual(
    paths.filter((path) => path.endsWith('.webp')).sort(),
    adapter ? images.map((image) => 'dist/plush/assets/' + image) : [],
  )
  return tarball
}

function versions(names: string[]) {
  return Object.fromEntries(names.map((name) => [name, installedVersion(name)]))
}

function installedVersion(name: string): string {
  const path = join(root, 'node_modules', name, 'package.json')

  return JSON.parse(readFileSync(path, 'utf8')).version
}

function install(consumer: string, framework: Framework, adapter: Tarball, shared: Tarball[]) {
  const { peers, tools } = consumers[framework]
  const manifest = {
    private: true,
    packageManager: pkg.packageManager,
    type: 'module',
    dependencies: {
      [adapter.name]: `file:${adapter.filename}`,
      ...versions(peers),
    },
    devDependencies: versions(['typescript', 'vite', '@types/node', ...tools]),
  }
  const overrides = Object.fromEntries(shared.map((pkg) => [pkg.name, `file:${pkg.filename}`]))

  writeFileSync(join(consumer, 'package.json'), JSON.stringify(manifest))
  writeFileSync(
    join(consumer, 'pnpm-workspace.yaml'),
    JSON.stringify({ overrides, minimumReleaseAgeExclude }),
  )
  run(consumer, 'pnpm', 'install', '--ignore-scripts')
}

function checkPackage(installed: string, tarball: Tarball) {
  for (const file of ['LICENSE', 'LICENSE-PLUSH.md']) {
    assert.deepEqual(readFileSync(join(installed, file)), readFileSync(join(root, file)), file)
  }

  const clients = tarball.files
    .map((file) => file.path)
    .filter(
      (path) =>
        path.endsWith('.js') && /^['"]use client['"]/.test(readFileSync(join(installed, path), 'utf8')),
    )
    .sort()

  assert.deepEqual(
    clients,
    tarball.name === '@meowsora/bloub-react'
      ? ['dist/components/BloubBot.js', 'dist/components/PlushBot.js']
      : [],
  )
}

async function checkInstalledImages(installed: string) {
  const plush = join(installed, 'dist/plush')
  const { ASSET_URLS } = await import(pathToFileURL(join(plush, 'assets.js')).href)
  assert.deepEqual(Object.keys(ASSET_URLS).sort(), images)

  for (const file of images) {
    const expected = pathToFileURL(realpathSync(join(plush, 'assets', file)))
    assert.equal(ASSET_URLS[file], expected.href, `Incorrect installed URL for ${file}`)
  }
}

// Load just the files served by a static host, without npm package resolution.
async function checkBrowserEntries(installed: string) {
  const browser = join(workspace, 'browser')
  cpSync(join(installed, 'dist'), browser, { recursive: true })

  const flat = await import(pathToFileURL(join(browser, 'browser.js')).href)
  assert.equal(typeof flat.createAvatars, 'function')
  assert(flat.BloubBot.renderToString().includes('<mask'))

  const entry = join(browser, 'plush/browser.js')
  const plush = await import(pathToFileURL(entry).href)
  const markup = plush.PlushBot.renderToString({ character: 'nexo', assetBase: '/avatars/' })
  assert(markup.includes('/avatars/nexo-body.webp'))

  const code = readFileSync(entry, 'utf8')
  for (const image of images) {
    assert(code.includes('./assets/' + image), `Missing browser URL for ${image}`)
  }
}

function checkBrowserBuild(consumer: string, entry: 'flat' | 'plush') {
  const ext = existsSync(join(consumer, 'flat.tsx')) ? 'tsx' : 'ts'
  cpSync(join(consumer, `${entry}.${ext}`), join(consumer, 'main.tsx'))
  run(consumer, 'pnpm', 'exec', 'vite', 'build', '--logLevel', 'warn')

  const folder = join(consumer, 'dist/assets')
  const files = readdirSync(folder)
  const scripts = files.filter((file) => file.endsWith('.js'))

  assert(scripts.length > 0, `No JavaScript emitted for ${entry}`)

  const code = scripts.map((file) => readFileSync(join(folder, file), 'utf8')).join('\n')

  if (entry === 'flat') {
    assert(!files.some((name) => name.endsWith('.webp')), 'Flat entry pulls in images')
    assert(!/\.webp|plush|data:image/i.test(code), 'Flat entry pulls in plush code or images')
    return
  }

  checkBundledImages(files)
  const urls = new Set(
    Array.from(code.matchAll(/["'`]\/assets\/([^"'`/]+\.webp)["'`]/g), (match) => match[1]),
  )
  const bundled = files.filter((name) => name.endsWith('.webp'))
  assert.deepEqual(urls, new Set(bundled), 'Browser asset URLs must match the emitted WebP files')
}

const browser = process.env.BLOUB_BROWSER ? await chromium.launch({ channel: 'chrome' }) : undefined

try {
  const tarballs = packWorkspace()
  const core = checkArchive(tarballs, 'core')
  const plush = checkArchive(tarballs, 'plush')
  const verified = [core, plush]

  for (const framework of Object.keys(consumers) as Framework[]) {
    const adapter = checkArchive(tarballs, framework)
    const consumer = join(workspace, framework)

    cpSync(join(root, 'tests/consumers', framework), consumer, {
      recursive: true,
    })
    cpSync(join(root, 'tests/consumers/index.html'), join(consumer, 'index.html'))
    install(consumer, framework, adapter, [core, plush])

    const installed = realpathSync(join(consumer, 'node_modules', adapter.name))
    checkPackage(installed, adapter)

    if (framework === 'vanilla') {
      const require = createRequire(join(installed, 'package.json'))
      for (const dependency of [core, plush]) {
        checkPackage(resolve(require.resolve(dependency.name), '../..'), dependency)
      }
      await checkBrowserEntries(installed)
    }

    await checkInstalledImages(installed)
    run(consumer, 'pnpm', 'exec', 'tsc', '--noEmit', 'false', '--outDir', 'compiled')
    run(consumer, 'pnpm', 'exec', 'tsc', '--module', 'Preserve')
    if (framework === 'svelte') {
      run(consumer, 'pnpm', 'exec', 'svelte-check', '--tsconfig', './tsconfig.svelte.json')
    }

    run(consumer, 'node', 'compiled/runtime.js')
    for (const entry of ['flat', 'plush'] as const) {
      checkBrowserBuild(consumer, entry)
      if (browser) {
        await checkRendering(browser, consumer, entry)
      }
    }

    verified.push(adapter)
    console.log(`Verified ${framework} entries and ${images.length} WebP images.`)
  }
  assert.equal(verified.length, tarballs.length)
  const manifest = verified.map(({ name, version, filename, integrity }) => ({
    name,
    version,
    filename,
    integrity,
  }))
  writeFileSync(join(archives, 'verified.json'), JSON.stringify(manifest))
} finally {
  await browser?.close()
  rmSync(workspace, {
    recursive: true,
    force: true,
  })
}
