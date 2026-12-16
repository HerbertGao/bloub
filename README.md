# @meowsora/bloub

Animated avatars for React. `BloubBot` draws a flat SVG. `PlushBot` adds soft textures with bundled WebP images. Import just the flat component to keep those images out of your app bundle.

Requires React `^19.3.1`.

```sh
npm install @meowsora/bloub
```

## Animate a flat avatar

Set `state` from your app to show when an assistant is thinking. Both avatars default to `idle` and support `thinking`, `wink`, `wide` and `notify`.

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
    />
  )
}

export { AssistantAvatar }
```

## Choose a plush avatar

Use `character` for a preset, or pair `shape` with a palette name or six-digit hex color. A character overrides `shape` and `color`.

```tsx
import { PlushBot } from '@meowsora/bloub/plush'

function PlushAvatars() {
  return (
    <>
      <PlushBot character="nexo" size={96} follow />
      <PlushBot shape="octopus" color="#3b93f0" size={96} state="asleep" />
    </>
  )
}

export { PlushAvatars }
```

## Size and motion

- Set `size` in CSS pixels. The default is 320.
- Add `follow` to track the pointer while idle.
- Use `paused` to let transitions finish before stopping, or `frozenAt={1}` to show the pose at one second.
- Pass `playing` to `BloubBot` to loop its built-in sequence. Supply `cycle` to choose your own order.

## Server rendering

Both components support server rendering. Plush images load in the browser by default. To include a preset in the initial HTML, serve the files from the installed package’s `dist/plush/assets/` directory at `/avatars/` and set `assetBase="/avatars/"`.

See `docs/avatars.md` in the source repository for all presets, custom cycles and playback controls.

## License

MIT. Adapted from [Bloub v0.7.0](https://github.com/NorbertBodziony/bloub/tree/4194610ee60664a7497c1055d2215e8f0f65b92f) by Jérémy Perret, including its animation data, implementation and plush artwork.
