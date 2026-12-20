# @meowsora/bloub-core

Sample an animated Bloub avatar with plain TypeScript. The engine has no DOM or framework dependencies.

```ts
import { BotEngine } from '@meowsora/bloub-core'

const engine = new BotEngine(100, 'thinking')
const frame = engine.sample(0.5)
```

Use `@meowsora/bloub-core/runtime` for browser playback, frame subscriptions and SVG rendering.
See the [avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) for presets and cycles.
