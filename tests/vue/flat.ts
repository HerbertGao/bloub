import { createApp, h, shallowRef } from 'vue'
import { BloubBot, defaultCycle } from '@meowsora/bloub-vue'
import type { BloubBotProps, BloubBotRef, StateId } from '@meowsora/bloub-vue'

const bot = shallowRef<BloubBotRef>()
const props: BloubBotProps = {
  playing: true,
  cycle: defaultCycle().blocks,
  expression: 'curious',
  follow: true,
  onStateChange(state: StateId) {
    document.title = state
  },
}

createApp(() => h(BloubBot, { ...props, ref: bot })).mount('#app')
bot.value?.seek(1)
