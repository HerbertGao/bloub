# @meowsora/bloub-solid

Animated SVG avatars for SolidJS 2.

```sh
npm install @meowsora/bloub-solid solid-js@^2 @solidjs/web@^2
```

```tsx
import { createSignal } from 'solid-js'
import { BloubBot } from '@meowsora/bloub-solid'
import { PlushBot } from '@meowsora/bloub-solid/plush'

function Avatars() {
  const [thinking, setThinking] = createSignal(false)

  return (
    <>
      <button onClick={() => setThinking(!thinking())}>Toggle thinking</button>
      <BloubBot shape="ghost" size={96} state={thinking() ? 'thinking' : 'idle'} follow />
      <PlushBot character="nexo" size={96} />
    </>
  )
}

export { Avatars }
```

See the [avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) for playback and server rendering. Review the [plush license](https://github.com/meowsora/bloub/blob/main/LICENSE) before using textured avatars.
