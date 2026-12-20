import assert from 'node:assert/strict'
import { createComponent } from 'solid-js'
import { renderToString } from '@solidjs/web'
import { BloubBot, BotEngine, POSES, STATES } from '@meowsora/bloub-solid'
import { PlushBot, PLUSH_STATES } from '@meowsora/bloub-solid/plush'

for (const { id } of STATES) {
  const frozenAt = POSES[id]
  const svg = renderToString(() =>
    createComponent(BloubBot, {
      state: id,
      frozenAt,
      ariaLabel: 'Quotes " & <script>',
    }),
  )
  assert(svg.startsWith('<svg'))
  assert(svg.includes(new BotEngine(100, id).sample(frozenAt).bodyPath))
  assert(!svg.includes('<script>'))
}

for (const state of PLUSH_STATES) {
  const svg = renderToString(() =>
    createComponent(PlushBot, {
      state,
      character: 'nexo',
      assetBase: '/img/',
    }),
  )
  assert(svg.includes('href="/img/nexo-body.webp"'))
}

const placeholder = renderToString(() => createComponent(PlushBot, { character: 'vita' }))
assert(!placeholder.includes('file:'))
assert(!placeholder.includes('<image'))
