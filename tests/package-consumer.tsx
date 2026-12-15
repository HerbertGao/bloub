import { useRef, useState } from 'react'
import { BloubBot, BotEngine, defaultCycle, type BloubBotRef, type StateId } from '@meowsora/bloub'

import { PLUSH_CHARACTERS, PLUSH_SHAPES, PlushBot, type PlushState } from '@meowsora/bloub/plush'

export function PackageConsumer() {
  const [playing, setPlaying] = useState(false)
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

export const frame = new BotEngine().sample(0)

const plushState: PlushState = 'thinking'
export const plushConsumer = (
  <>
    <PlushBot character={PLUSH_CHARACTERS[0]!.id} state={plushState} expression="happy" size={96} />
    <PlushBot shape="ghost" expression="happy" color="blue" />
    <PlushBot shape={PLUSH_SHAPES[0]!} color="#3b93f0" state="wink" transition="pop" />
  </>
)
