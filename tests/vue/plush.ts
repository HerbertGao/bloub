import { createApp, h } from 'vue'
import { PlushBot, PLUSH_CHARACTERS } from '@meowsora/bloub-vue/plush'
import type { PlushBotProps } from '@meowsora/bloub-vue/plush'

const props: PlushBotProps = {
  character: PLUSH_CHARACTERS[0]!.id,
  state: 'thinking',
  transition: 'warp',
}

createApp(() => h('div', [h(PlushBot, props), h(PlushBot, { shape: 'ghost', color: 'blue' })])).mount(
  '#app',
)
