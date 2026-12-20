import { PlushBot, PLUSH_CHARACTERS } from '@meowsora/bloub/plush'
import type { PlushBotProps } from '@meowsora/bloub/plush'

const props: PlushBotProps = {
  character: PLUSH_CHARACTERS[0]!.id,
  state: 'thinking',
}

const avatar = new PlushBot({
  target: document.getElementById('app')!,
  ...props,
})

avatar.update({ character: 'nexo', transition: 'warp' })
window.addEventListener('pagehide', avatar.destroy)
