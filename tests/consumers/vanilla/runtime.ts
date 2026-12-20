import assert from 'node:assert/strict'
import { BloubBot, BotEngine } from '@meowsora/bloub'
import { PlushBot, PLUSH_CHARACTERS } from '@meowsora/bloub/plush'

const svg = BloubBot.renderToString({
  state: 'thinking',
  frozenAt: 0.25,
  ariaLabel: 'Quotes " & <script>',
})

assert(svg.includes(new BotEngine(100, 'thinking').sample(0.25).bodyPath))
assert(svg.includes('Quotes &quot; &amp; &lt;script&gt;'))
assert(!svg.includes('<script>'))

for (const { id, body } of PLUSH_CHARACTERS) {
  const placeholder = PlushBot.renderToString({ character: id })
  const hosted = PlushBot.renderToString({ character: id, assetBase: '/img/' })

  assert(!placeholder.includes('file:'))
  assert(!placeholder.includes('<image'))
  assert(hosted.includes(`href="/img/${body}"`))
  assert(!hosted.includes('onErrorCapture'))
}
