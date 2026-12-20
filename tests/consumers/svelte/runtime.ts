import assert from 'node:assert/strict'
import { render } from 'svelte/server'
import { BloubBot, BotEngine, POSES, STATES } from '@meowsora/bloub-svelte'
import { PlushBot, PLUSH_STATES } from '@meowsora/bloub-svelte/plush'

for (const { id } of STATES) {
  const frozenAt = POSES[id]
  const { body } = render(BloubBot, {
    props: {
      state: id,
      frozenAt,
      ariaLabel: 'Quotes " & <script>',
    },
  })
  assert(body.includes('<svg'))
  assert(body.includes(new BotEngine(100, id).sample(frozenAt).bodyPath))
  assert(!body.includes('<script>'))
}

for (const state of PLUSH_STATES) {
  const { body } = render(PlushBot, {
    props: {
      state,
      character: 'nexo',
      assetBase: '/img/',
    },
  })
  assert(body.includes('href="/img/nexo-body.webp"'))
}

const placeholder = render(PlushBot, { props: { character: 'vita' } })
assert(!placeholder.body.includes('file:'))
assert(!placeholder.body.includes('<image'))
