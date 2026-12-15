# Avatar reference

## Appearance

| Prop         | Accepted values                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shape`      | `circle`, `pebble`, `squircle`, `capsule`, `triangle`, `hexagon`, `cloud`, `droplet`, `square`, `diamond`, `pentagon`, `ghost`, `jellyfish`, `octopus`                |
| `expression` | `neutral`, `attentive`, `surprised`, `excited`, `happy`, `laughing`, `angry`, `sad`, `scared`, `wary`, `confused`, `curious`, `proud`, `shy`, `unimpressed`, `sleepy` |
| `color`      | `ink`, `cream`, `brown`, `red`, `orange`, `amber`, `green`, `turquoise`, `blue`, `purple`, `pink`, `gray` or a six-digit hex color such as `#3b93f0`                  |
| `character`  | Plush presets include `nexo`, `vita`, `cloe`, `malu`, `yoshi` and `fred`.                                                                                             |
| `transition` | Plush avatars support `flip`, `pop`, `warp`, `dissolve` and `cut`. The default is `flip`.                                                                             |

Read `SHAPES`, `EXPRESSIONS` and `COLORS` from `@meowsora/bloub` to list the available options. The `@meowsora/bloub/plush` entry also exports `PLUSH_CHARACTERS`, `PLUSH_TRANSITIONS` and `PLUSH_STATES`.

## Animation states

| Avatar     | `state`                                                                                   |
| ---------- | ----------------------------------------------------------------------------------------- |
| Both       | `idle`, `thinking`, `wink`, `wide`, `notify`                                              |
| Flat only  | `alert`, `exclaim`, `sleep`, `egg`, `hexagon`, `play`, `orbit`, `burst`, `comet`, `swirl` |
| Plush only | `asleep`, `failed`                                                                        |

The default flat sequence, `defaultCycle().blocks`, has 14 blocks. Set `state="swirl"` to play the extra swirl animation. The flat `sleep` state shrinks the avatar to a pulsing dot. In the plush `asleep` state, the avatar closes its eyes and sleep symbols float above it.

Pass a `ref` to `BloubBot` to access a `BloubBotRef`. Call `seek(index, offset)` to move to a block using a zero-based index and an offset in seconds. Use `renderAt(seconds)` to render a point in the sequence. For a still image of one state, set `frozenAt={POSES[state]}`.

## Rendering details

- `src/core` computes geometry from elapsed seconds. Each silhouette has 64 points sampled at equal angles so the engine can interpolate corresponding points between shapes. The body radius is 100. The SVG spans -158 to 158 on each axis to leave room for orbits and comet trails.
- The engine projects eyes onto a sphere and precomputes eye offsets for each shape, state and expression to reduce jitter near the edges. State transitions start from the current frame.
- `src/utils` schedules animation frames. Avatars with the same frame rate share a callback while keeping independent clocks. Their clocks pause offscreen by default.
- `src/plush` handles textures, eyes and transitions. It tints grayscale bodies and caches the results. Only `warp` uses WebGL 2. If WebGL 2 is unavailable, the image changes immediately.
- Use a browser bundler that supports `new URL(..., import.meta.url)`, or serve the contents of `dist/package/plush/assets/` from a public directory and set `assetBase="/avatars/"` to match its URL. By default, the server returns a placeholder SVG and the browser loads the plush images during hydration. With a public `assetBase`, the server can include the preset character's body image in the initial HTML.
