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
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'
import { checkRendering } from './browser.ts'
import pkg from '../package.json' with { type: 'json' }
import { checkBundledImages, images } from './assets.ts'

type Framework = 'vanilla' | 'react' | 'vue' | 'solid' | 'svelte'

type Tarball = {
  name: string
  version: string
  filename: string
  integrity: string
  files: { path: string }[]
}

const peers: Record<Framework, string[]> = {
  vanilla: [],
  react: ['react', 'react-dom'],
  vue: ['vue'],
  solid: ['solid-js', '@solidjs/web'],
  svelte: ['svelte'],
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
  const paths = new Set(tarball.files.map((file) => file.path))
  const metadata = ['LICENSE', 'LICENSE-PLUSH.md', 'README.md', 'package.json']
  const entries = ['dist/index.js', 'dist/index.d.ts']

  if (name !== 'core' && name !== 'plush') {
    entries.push('dist/plush/index.js', 'dist/plush/index.d.ts')
  }

  if (name === 'vanilla') {
    entries.push('dist/browser.js', 'dist/plush/browser.js')
  }

  if (name === 'svelte') {
    entries.push('dist/index.server.js', 'dist/plush/index.server.js')
    for (const component of ['BloubBot', 'PlushBot']) {
      const source = `dist/components/${component}.svelte`
      entries.push(source, source + '.js')
    }
  }

  for (const file of [...metadata, ...entries]) {
    assert(paths.has(file), `Missing ${name}/${file}`)
  }

  for (const path of paths) {
    assert(
      metadata.includes(path) || entries.includes(path) || /^dist\/.*\.(js|d\.ts|webp)$/.test(path),
      `Unexpected ${path}`,
    )
  }

  if (name !== 'core' && name !== 'plush') {
    const dir = 'dist/plush/assets'

    for (const image of images) {
      assert(paths.has(`${dir}/${image}`), `Missing packaged ${image}`)
    }
  } else {
    assert(!tarball.files.some((file) => file.path.endsWith('.webp')), 'Shared packages duplicate textures')
  }

  return tarball
}

function installedVersion(name: string): string {
  const path = join(root, 'node_modules', name, 'package.json')

  return JSON.parse(readFileSync(path, 'utf8')).version
}

function install(consumer: string, framework: Framework, adapter: Tarball, shared: Tarball[]) {
  const tools = ['typescript', 'vite', '@types/node']
  const dependencies: Record<string, string> = {
    [adapter.name]: `file:${adapter.filename}`,
  }

  for (const peer of peers[framework]) {
    dependencies[peer] = installedVersion(peer)
  }

  if (framework === 'react') {
    tools.push('@types/react', '@types/react-dom')
  }

  if (framework === 'solid') {
    tools.push('@solidjs/vite-plugin')
  }

  if (framework === 'svelte') {
    tools.push('@sveltejs/vite-plugin-svelte', '@sveltejs/ts-content-mapper', 'svelte-check')
  }

  const manifest = {
    private: true,
    packageManager: pkg.packageManager,
    type: 'module',
    dependencies,
    devDependencies: Object.fromEntries(tools.map((name) => [name, installedVersion(name)])),
  }
  const overrides = Object.fromEntries(shared.map((pkg) => [pkg.name, `file:${pkg.filename}`]))

  writeFileSync(join(consumer, 'package.json'), JSON.stringify(manifest))
  writeFileSync(
    join(consumer, 'pnpm-workspace.yaml'),
    JSON.stringify({ overrides, minimumReleaseAgeExclude }),
  )
  run(consumer, 'pnpm', 'install', '--ignore-scripts')

  const store = readdirSync(join(consumer, 'node_modules/.pnpm'))

  for (const peer of Object.values(peers).flat()) {
    const expected = peers[framework].includes(peer)
    const prefix = peer.replace('/', '+') + '@'
    assert.equal(
      store.some((name) => name.startsWith(prefix)),
      expected,
      `${framework} dependency on ${peer}`,
    )
  }
}

function checkPackage(installed: string, tarball: Tarball) {
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  const core = tarball.name === '@meowsora/bloub-core'
  assert.equal(manifest.license, core ? 'MIT' : 'MIT AND PolyForm-Noncommercial-1.0.0')
  assert.equal(manifest.version, pkg.version)

  for (const version of Object.values(manifest.dependencies ?? {})) {
    assert.equal(version, tarball.version, 'Workspace dependencies must resolve to the same release')
  }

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

// Check the JavaScript graph without DOM types, framework peers or declaration files.
function checkAppearanceModules(consumer: string, plush: string, core: string) {
  const standalone = join(workspace, 'standalone')
  const modules = join(standalone, 'node_modules/@meowsora/bloub-core')
  const options = {
    recursive: true,
    filter: (file: string) => !file.endsWith('.d.ts') && !file.endsWith('.webp'),
  }
  cpSync(join(plush, 'dist'), standalone, options)
  cpSync(join(core, 'dist'), join(modules, 'dist'), options)
  cpSync(join(core, 'package.json'), join(modules, 'package.json'))
  const flags = [
    '--ignoreConfig',
    '--noEmit',
    '--checkJs',
    '--module',
    'NodeNext',
    '--strict',
    'false',
    '--lib',
    'es2022',
  ]
  const entries = ['appearance.js', 'tint.js'].map((file) => join(standalone, file))
  run(consumer, 'pnpm', 'exec', 'tsc', ...flags, '--noUncheckedSideEffectImports', ...entries)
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

  for (const framework of Object.keys(peers) as Framework[]) {
    const adapter = checkArchive(tarballs, framework)
    const consumer = join(workspace, framework)

    cpSync(join(root, 'tests', framework), consumer, {
      recursive: true,
    })
    cpSync(join(root, 'tests/index.html'), join(consumer, 'index.html'))
    install(consumer, framework, adapter, [core, plush])

    const installed = realpathSync(join(consumer, 'node_modules', adapter.name))
    const shared = resolve(installed, '../..')
    const corePath = realpathSync(join(shared, core.name))
    const plushPath = realpathSync(join(shared, plush.name))
    checkPackage(installed, adapter)
    checkPackage(corePath, core)
    checkPackage(plushPath, plush)

    if (framework === 'vanilla') {
      checkAppearanceModules(consumer, plushPath, corePath)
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
