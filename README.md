# Bloub

Bloub is a React library for animated avatars in flat and plush styles. Change a prop to make an avatar wink, follow the pointer, or show a badge when a new message arrives.

[Try the playground](https://bloub.meowsora.com/) · [Avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) · [npm](https://www.npmjs.com/package/@meowsora/bloub)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/meowsora/bloub/main/docs/avatars-dark.webp" />
  <img src="https://raw.githubusercontent.com/meowsora/bloub/main/docs/avatars.webp" alt="Flat avatars above plush avatars in the idle, thinking, wink, wide, and notify states." />
</picture>

## Installation

```sh
npm install @meowsora/bloub
```

Choose `BloubBot` for flat shapes or `PlushBot` for soft textures. Both components render SVG and include TypeScript definitions. Importing only `BloubBot` keeps the plush code and images out of your bundle.

## Animate a flat avatar

Use `state` to show when a chat assistant is thinking. This ghost follows the pointer while idle and turns into three pulsing dots while the assistant prepares a reply.

```tsx
import { BloubBot } from '@meowsora/bloub'

function AssistantAvatar({ isThinking }: { isThinking: boolean }) {
  return (
    <BloubBot
      size={96}
      shape="ghost"
      color="purple"
      expression="curious"
      state={isThinking ? 'thinking' : 'idle'}
      ariaLabel={isThinking ? 'Assistant is thinking' : 'Assistant'}
      follow
    />
  )
}

export { AssistantAvatar }
```

## Use a plush character

See the [plush license terms](#license-and-credits) before using this entry. `PlushBot` uses bundled WebP textures. In the `thinking` state, the character stays visible and the dots appear above its head.

Choose a preset with `character`, or combine `shape` and `color` to create your own. The second example recreates the orange triangle in the preview.

```tsx
import { PlushBot } from '@meowsora/bloub/plush'

function PlushAvatars() {
  return (
    <>
      <PlushBot character="nexo" size={96} state="thinking" />
      <PlushBot shape="triangle" color="#ffab31" state="wide" size={96} />
    </>
  )
}

export { PlushAvatars }
```

For a small custom avatar, pass its display width in CSS pixels as `size`. Narrow eyes widen automatically up to 70 px. Use `eyeScale={1}` to keep their original dimensions. See [small plush avatars](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#small-plush-avatars) for examples.

## Control motion

- Set `state` to select an animation. Both styles support `idle`, `thinking`, `wink`, `wide`, and `notify`.
- Use `paused` to let transitions settle. Pointer tracking stays active. For a still image, use `frozenAt={1}` to show the pose one second into the animation.
- Add `playing` to `BloubBot` to loop the built-in sequence, or pass `cycle` with `playing` to loop your own sequence.

See the [preset list](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#presets), [custom cycle example](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#flat-animation-cycles), and [server rendering guide](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#server-rendering-and-plush-assets).

## Contributing

See the [contributing guide](https://github.com/meowsora/bloub/blob/main/CONTRIBUTING.md) to run the playground locally, report a bug, or submit a change.

## License and credits

The flat entry and shared engine are MIT licensed. New contributions to the plush entry use [PolyForm Noncommercial 1.0.0](https://github.com/meowsora/bloub/blob/main/LICENSE-PLUSH.md). Earlier MIT grants through 1.0.0 remain in effect, including the original textures. See [license scope and notices](https://github.com/meowsora/bloub/blob/main/LICENSE).

This React port adapts the animation data, implementation, and plush artwork from Jérémy Perret’s [Bloub v0.7.0](https://github.com/NorbertBodziony/bloub/tree/4194610ee60664a7497c1055d2215e8f0f65b92f). The fur contrast, edge treatment, and eye sizing follow the [MIT-licensed v0.7.1 update](https://github.com/NorbertBodziony/bloub/tree/220137d3522afa3e9b54c3c808b01c8c3f6b013a).
