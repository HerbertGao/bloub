import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BloubBot, defaultCycle } from '@meowsora/bloub'
import type { BloubBotRef, StateId } from '@meowsora/bloub'

function FlatAvatar() {
  const [playing, setPlaying] = useState(true)
  const bot = useRef<BloubBotRef>(null)
  const state: StateId = 'orbit'

  return (
    <BloubBot
      ref={bot}
      shape="ghost"
      color="blue"
      expression="curious"
      state={state}
      cycle={defaultCycle().blocks}
      playing={playing}
      onPlayingChange={setPlaying}
    />
  )
}

createRoot(document.getElementById('app')!).render(<FlatAvatar />)
