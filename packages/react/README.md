# @meowsora/bloub-react

Animated SVG avatars for React. Starting in Bloub 3, replace the React imports from `@meowsora/bloub` and `@meowsora/bloub/plush` with the entries below. Component props and ref methods remain the same.

```sh
npm install @meowsora/bloub-react
```

```tsx
import { BloubBot } from '@meowsora/bloub-react'
import { PlushBot } from '@meowsora/bloub-react/plush'

function Avatars() {
  return (
    <>
      <BloubBot shape="ghost" color="purple" size={96} follow />
      <PlushBot character="nexo" state="thinking" size={96} />
    </>
  )
}

export { Avatars }
```

See the [avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) for playback and server rendering. Review the [plush license](https://github.com/meowsora/bloub/blob/main/LICENSE) before using textured avatars.
