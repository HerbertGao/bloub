# Avatar reference

## Appearance

| Prop         | Accepted values                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shape`      | `circle`, `pebble`, `squircle`, `capsule`, `triangle`, `hexagon`, `cloud`, `droplet`, `square`, `diamond`, `pentagon`, `ghost`, `jellyfish`, `octopus`                |
| `expression` | `neutral`, `attentive`, `surprised`, `excited`, `happy`, `laughing`, `angry`, `sad`, `scared`, `wary`, `confused`, `curious`, `proud`, `shy`, `unimpressed`, `sleepy` |
| `color`      | `ink`, `cream`, `brown`, `red`, `orange`, `amber`, `green`, `turquoise`, `blue`, `purple`, `pink`, `gray` or a six-digit hex color such as `#3b93f0`                  |
| `character`  | Plush presets include `nexo`, `vita`, `cloe`, `malu`, `yoshi` and `fred`.                                                                                             |
| `transition` | Plush avatars support `flip`, `pop`, `warp`, `dissolve` and `cut`. The default is `flip`.                                                                             |

Both components default to a 320 px circle in `ink` with a `neutral` face. Set `size` to change both dimensions in CSS pixels. Use `className`, `style` and `ariaLabel` on the root SVG.

- `BloubBot` uses `paper` for the eyes and distant particles. It accepts CSS colors and defaults to `#f9f9f9`.
- `PlushBot` uses the selected character’s shape, color and default face. Omit `character` to choose your own shape and color. Set `eyeScale` to adjust eye size and spacing together. It defaults to 1. Use 0 to hide the eyes.
- Pass a `BotExpression` object to `expression` for a custom face. Use any string for its `id`. Supply a new object when the face changes so cached eye placement stays accurate.

The main entry exports `SHAPES`, `EXPRESSIONS`, `COLORS` and `STATES`. Each entry has an `id`. The plush entry exports `PLUSH_CHARACTERS` with character details and `PLUSH_SHAPES`, `PLUSH_TRANSITIONS` and `PLUSH_STATES` as lists of IDs.

## Animation states

| Avatar     | `state`                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------- |
| Both       | `idle`, `thinking`, `wink`, `wide`, `notify`                                              |
| Flat only  | `alert`, `exclaim`, `sleep`, `egg`, `hexagon`, `play`, `orbit`, `burst`, `comet`, `swirl` |
| Plush only | `asleep`, `failed`                                                                        |

Set `state` to select one animation. Both avatars default to `idle`. Flat `thinking` turns the body into three pulsing dots. Plush `thinking` keeps the body and places the dots above it. Flat `sleep` shrinks to a dot. Plush `asleep` closes the eyes and adds floating sleep symbols.

Flat avatars use your `expression` in `idle` and `swirl`. Plush avatars use it in `idle` and `thinking`. Other states supply their own faces. Check `baseBody` on each flat state to see whether it uses your chosen shape.

## Timing and pointer tracking

All time values are in seconds.

| Prop           | Effect                                                                                                                               |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `initialPhase` | Start at an offset on mount. A cycle uses its own timeline. A standalone state uses its local time.                                  |
| `fps`          | Limit the frame rate. Omit it or pass 0 to follow the display refresh rate.                                                          |
| `autoPause`    | Pause offscreen and in hidden tabs by default. Set to `false` to opt out.                                                            |
| `paused`       | Hold cycle progress and let transitions settle. Active pointer tracking can keep the avatar moving.                                  |
| `frozenAt`     | Draw a fixed pose in the current state. This stops the live clock, ignores `initialPhase` on mount and skips plush body transitions. |
| `follow`       | Track a mouse or pen in `idle`. Flat avatars can also follow in `swirl`.                                                             |

For a still flat avatar, use `state="wink"` with `frozenAt={POSES.wink}`. The main entry exports `POSES` with a suggested time for every flat state.

## Loop a flat animation

Pass `playing` to loop the 14 blocks in `defaultCycle().blocks`. The extra `swirl` state is available in custom cycles. Each block lasts for its full `duration`, including the transition into it. Use `makeBlock` for the preset duration.

```tsx
import { BloubBot, makeBlock } from '@meowsora/bloub'

const cycle = [makeBlock('idle'), { state: 'thinking', duration: 3 }, makeBlock('wink')] as const

function LoopingAvatar() {
  return <BloubBot size={96} cycle={cycle} playing />
}

export { LoopingAvatar }
```

- Set `playing={false}` to stay on the current block while its animation continues. Use `paused` to stop at rest.
- Change `block` to select a zero-based index. Set `elapsed` on mount or when resuming playback. Changing `elapsed` alone leaves the current position unchanged.
- Use `onBlockChange`, `onStateChange` and `onElapsedChange` to display progress. The parent controls `playing` directly.
- Pass a `BloubBotRef` through `ref` to access the root `svg`. Call `seek(index, offset)` to change live playback. Call `renderAt(seconds)` to preview a cycle frame without moving the live clock. The next live frame replaces the preview.
- Use `totalDuration(cycle)`, `offsetOf(cycle, index)` and `blockAt(cycle, seconds)` to build a timeline. Times wrap in either direction.

For scripted motion, pass a `gaze` function that returns a `Look` from elapsed seconds. Active pointer tracking takes priority. A custom `layer` can read `frame()`, sampled `time()` and live `clock()`. It replaces the body, eyes, particles and badge between the back and front orbit paths. Use `BotEngine` directly to sample geometry outside React.

## Plush images and server rendering

The plush entry uses `new URL(..., import.meta.url)` for its WebP files. With a compatible bundler, the server renders an SVG placeholder and the browser loads the images during hydration.

To include a preset body in the initial HTML, serve the contents of `dist/package/plush/assets/` from the installed package at a public path such as `/avatars/`. Include the trailing slash in `assetBase`.

```tsx
import { PlushBot } from '@meowsora/bloub/plush'

function ServerAvatar() {
  return <PlushBot character="nexo" assetBase="/avatars/" size={96} />
}

export { ServerAvatar }
```

Custom colors require browser tinting. If tinting fails, the avatar keeps its last loaded body or uses a flat silhouette on the first load. Cross-origin image hosts must allow anonymous CORS requests for tinting and `warp`.

Changing a character, shape or color uses `transition`. Choose `cut` for an immediate switch. Only `warp` needs WebGL 2. If it cannot initialize, the destination image appears directly.
