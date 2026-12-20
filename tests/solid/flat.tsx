import { createSignal } from 'solid-js'
import { render } from '@solidjs/web'
import { BloubBot } from '@meowsora/bloub-solid'
import type { BloubBotRef, StateId } from '@meowsora/bloub-solid'

function Example() {
  const [state, setState] = createSignal<StateId>('idle')
  const [avatar, setAvatar] = createSignal<BloubBotRef>()

  return (
    <>
      <button onClick={() => setState('thinking')}>Think</button>
      <button onClick={() => avatar()?.seek(1)}>Seek</button>
      <BloubBot ref={setAvatar} shape="ghost" state={state()} size={96} follow />
    </>
  )
}

render(() => <Example />, document.getElementById('app')!)
