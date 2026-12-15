import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { gzipSync } from 'node:zlib'

const root = resolve(import.meta.dirname, '..')
const consumer = mkdtempSync(join(tmpdir(), 'bloub-consumer-'))

function installedVersion(name) {
  return JSON.parse(readFileSync(join(root, 'node_modules', name, 'package.json'), 'utf8')).version
}

function run(command, ...args) {
  execFileSync(command, args, {
    cwd: consumer,
    stdio: 'inherit',
  })
}

function pack() {
  const output = execFileSync('npm', ['pack', '--json', '--pack-destination', consumer], {
    cwd: root,
  })
  const [packed] = Object.values(JSON.parse(output))
  const paths = packed.files.map((file) => file.path)
  for (const name of ['LICENSE', 'README.md', 'package.json']) {
    assert(paths.includes(name), `Missing ${name}`)
  }
  for (const path of paths) {
    assert(
      !path.endsWith('.map') && !/^(src|playground|dist\/playground)\//.test(path),
      `Unexpected ${path}`,
    )
  }
  return packed
}

function install(filename) {
  const react = process.env.BLOUB_REACT_VERSION ?? installedVersion('react')
  const tools = [
    '@types/node',
    '@types/react',
    '@types/react-dom',
    '@vitejs/plugin-react',
    'typescript',
    'vite',
  ]
  const manifest = {
    private: true,
    type: 'module',
    dependencies: {
      '@meowsora/bloub': `file:./${filename}`,
      react,
      'react-dom': react,
    },
    devDependencies: Object.fromEntries(tools.map((name) => [name, installedVersion(name)])),
  }
  writeFileSync(join(consumer, 'package.json'), JSON.stringify(manifest))
  run('pnpm', 'install', '--ignore-scripts')
}

function prepareTests() {
  cpSync(join(root, 'tests'), join(consumer, 'src'), {
    recursive: true,
  })
  const compilerOptions = {
    strict: true,
    noEmit: true,
    module: 'Preserve',
    jsx: 'react-jsx',
    types: ['node', 'vite/client'],
  }
  writeFileSync(join(consumer, 'tsconfig.json'), JSON.stringify({ compilerOptions }))
  writeFileSync(
    join(consumer, 'vite.config.ts'),
    `import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

const config = defineConfig({
  plugins: [react()],
})

export default config
`,
  )

  const samples = {
    react: ['', '<div />'],
    flat: [
      "import { BloubBot, defaultCycle } from '@meowsora/bloub'",
      '<BloubBot cycle={defaultCycle().blocks} playing />',
    ],
    plush: [
      "import { PlushBot } from '@meowsora/bloub/plush'",
      '<PlushBot character="nexo" state="thinking" />',
    ],
  }
  for (const [name, [imports, element]] of Object.entries(samples)) {
    writeFileSync(
      join(consumer, 'src', `${name}.tsx`),
      `import { createRoot } from 'react-dom/client'
${imports}

createRoot(document.getElementById('app')!).render(${element})
`,
    )
  }
}

function build(name) {
  const html = `<div id="app"></div><script type="module" src="/src/${name}.tsx"></script>`
  writeFileSync(join(consumer, 'index.html'), html)
  run('pnpm', 'exec', 'vite', 'build', '--logLevel', 'warn')
  const assets = join(consumer, 'dist/assets')
  const files = readdirSync(assets)
  const scripts = files
    .filter((file) => file.endsWith('.js'))
    .map((file) => readFileSync(join(assets, file)))
  const bytes = scripts.reduce((total, code) => total + gzipSync(code).length, 0)
  const images = files.filter((file) => file.endsWith('.webp'))
  return { bytes, images, scripts }
}

try {
  const packed = pack()
  install(packed.filename)
  prepareTests()
  run('pnpm', 'exec', 'tsc')
  run('node', 'src/package-runtime.ts')

  const baseline = build('react')
  const flat = build('flat')
  assert.equal(flat.images.length, 0, 'Flat entry pulls in images')
  for (const code of flat.scripts) {
    assert(!/\.webp|plush|data:image/i.test(code.toString()), 'Flat entry pulls in plush code or images')
  }
  const addedBytes = flat.bytes - baseline.bytes
  assert(addedBytes <= 40_000, `Flat entry adds ${addedBytes} gzip bytes`)

  const plush = build('plush')
  const originals = readdirSync(join(root, 'src/plush/assets')).filter((name) => name.endsWith('.webp'))
  assert.equal(plush.images.length, originals.length, 'Unexpected number of WebP assets')
  for (const file of originals) {
    const prefix = file.slice(0, -5) + '-'
    assert(
      packed.files.some(({ path }) => path === `dist/package/assets/${file}`),
      `Missing packaged ${file}`,
    )
    assert(
      plush.images.some((image) => image.startsWith(prefix)),
      `Consumer build omitted ${file}`,
    )
  }

  console.log(
    `bloub tarball: ${packed.size} bytes, ${packed.entryCount} files, ${plush.images.length} WebP images, flat entry adds ${addedBytes} gzip bytes`,
  )
} finally {
  rmSync(consumer, {
    recursive: true,
    force: true,
  })
}
