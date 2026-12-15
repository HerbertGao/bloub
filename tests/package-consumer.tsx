import { useRef, useState } from 'react'
import { BloubBot, BotEngine, defaultCycle } from '@meowsora/bloub'
import type { BloubBotRef, StateId } from '@meowsora/bloub'
import { PLUSH_CHARACTERS, PLUSH_SHAPES, PlushBot } from '@meowsora/bloub/plush'
import type { PlushState } from '@meowsora/bloub/plush'

function PackageConsumer() {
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

const frame = new BotEngine().sample(0)

const plushState: PlushState = 'thinking'
const plushConsumer = (
  <>
    <PlushBot character={PLUSH_CHARACTERS[0]!.id} state={plushState} expression="happy" size={96} />
    <PlushBot shape="ghost" expression="happy" color="blue" />
    <PlushBot shape={PLUSH_SHAPES[0]!} color="#3b93f0" state="wink" transition="pop" />
  </>
)

export { PackageConsumer, frame, plushConsumer }
