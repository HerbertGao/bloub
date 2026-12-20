import { useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { BloubBot, EXPRESSIONS, defaultCycle } from '@meowsora/bloub-react'
import type { BloubBotRef, StateId } from '@meowsora/bloub-react'

function FlatAvatar() {
  const bot = useRef<BloubBotRef>(null)
  const state: StateId = 'orbit'
  const cycle = [{ state, duration: 3 }, ...defaultCycle().blocks] as const
  const face = { ...EXPRESSIONS[0]!, id: 'my-face' }

  return <BloubBot ref={bot} shape="ghost" color="blue" expression={face} cycle={cycle} playing />
}

createRoot(document.getElementById('app')!).render(<FlatAvatar />)
