import { createRoot } from 'react-dom/client'
import { PLUSH_CHARACTERS, PLUSH_SHAPES, PlushBot } from '@meowsora/bloub-react/plush'
import type { PlushState } from '@meowsora/bloub-react/plush'

const state: PlushState = 'thinking'

createRoot(document.getElementById('app')!).render(
  <>
    <PlushBot character="nexo" state={state} />
    <PlushBot character={PLUSH_CHARACTERS[0]!.id} expression="happy" size={96} />
    <PlushBot shape="ghost" expression="happy" color="blue" />
    <PlushBot shape={PLUSH_SHAPES[0]!} color="#3b93f0" state="wink" transition="pop" />
  </>,
)
