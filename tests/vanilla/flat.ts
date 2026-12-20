import { BloubBot, defaultCycle } from '@meowsora/bloub'
import type { BloubBotProps, BloubBotRef } from '@meowsora/bloub'

const target = document.getElementById('app')!
const props: BloubBotProps = {
  shape: 'ghost',
  color: 'purple',
  cycle: defaultCycle().blocks,
  playing: true,
}

const avatar = new BloubBot({ target, ...props })
const controls: BloubBotRef = avatar
controls.seek(1)
avatar.update({ size: 96, follow: true })
window.addEventListener('pagehide', avatar.destroy)
