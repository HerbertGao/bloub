import { createSignal } from 'solid-js'
import { render } from '@solidjs/web'
import { PlushBot } from '@meowsora/bloub-solid/plush'
import type { PlushCharacterId } from '@meowsora/bloub-solid/plush'

function Example() {
  const [character, setCharacter] = createSignal<PlushCharacterId>('nexo')

  return (
    <>
      <button onClick={() => setCharacter('vita')}>Switch</button>
      <PlushBot character={character()} size={96} transition="warp" />
    </>
  )
}

render(() => <Example />, document.getElementById('app')!)
