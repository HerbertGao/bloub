import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { BloubBot, BotEngine, defaultCycle } from '@meowsora/bloub-vue'
import { PLUSH_CHARACTERS, PlushBot } from '@meowsora/bloub-vue/plush'

const base = '/nested/images/'
const html = await renderToString(
  createSSRApp(() =>
    h('div', [
      h(BloubBot, { state: 'thinking', frozenAt: 1 }),
      h(BloubBot, { cycle: defaultCycle().blocks, frozenAt: 0 }),
      h(PlushBot, { character: 'nexo' }),
      ...PLUSH_CHARACTERS.map(({ id }) => h(PlushBot, { character: id, assetBase: base, frozenAt: 0 })),
    ]),
  ),
)

if (!html.includes(new BotEngine(100, 'thinking').sample(1).bodyPath) || html.includes('file://')) {
  throw new Error('Unexpected server markup for Vue avatars')
}

for (const { body } of PLUSH_CHARACTERS) {
  if (!html.includes(base + body)) {
    throw new Error(`Missing hosted texture ${body}`)
  }
}

const template = await renderToString(
  createSSRApp({
    components: {
      BloubBot,
      PlushBot,
    },
    template: `
    <div>
      <BloubBot :frozen-at="0.5" color="purple">
        <template #layer="{ ink, time }">
          <circle :fill="ink()" :r="time()" />
        </template>
      </BloubBot>
      <PlushBot character="nexo" asset-base="/hosted/" :eye-scale="0" />
    </div>
  `,
  }),
)

if (
  !template.includes('fill="#8b5cf6"') ||
  !template.includes('r="0.5"') ||
  !template.includes('/hosted/nexo-body.webp') ||
  template.includes('nexo-eye')
) {
  throw new Error('Unexpected markup for Vue template bindings or the layer slot')
}
