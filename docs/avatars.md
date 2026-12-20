# Avatar reference

Use the [playground](https://bloub.meowsora.com/) to compare shapes, expressions, and animations in both styles.

| Environment | `BloubBot`               | `PlushBot`                     |
| ----------- | ------------------------ | ------------------------------ |
| Vanilla JS  | `@meowsora/bloub`        | `@meowsora/bloub/plush`        |
| React       | `@meowsora/bloub-react`  | `@meowsora/bloub-react/plush`  |
| Vue         | `@meowsora/bloub-vue`    | `@meowsora/bloub-vue/plush`    |
| SolidJS     | `@meowsora/bloub-solid`  | `@meowsora/bloub-solid/plush`  |
| Svelte      | `@meowsora/bloub-svelte` | `@meowsora/bloub-svelte/plush` |

Use `expression` for the resting face and `state` for what the avatar is doing. With `expression="curious"`, switching from `state="wink"` to `state="idle"` brings back the curious face.

## Appearance

Without props, both components render a 320 × 320 px circle in `ink` with a `neutral` expression.

| Prop                 | What it controls                                                                                                  |
| -------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `size`               | Width and height of the SVG in CSS pixels.                                                                        |
| `shape`              | Resting body outline, such as `ghost` or `octopus`.                                                               |
| `color`              | Body color. Use a palette name or a six-digit hex value such as `#3b93f0`.                                        |
| `expression`         | A face preset or a custom `BotExpression` object.                                                                 |
| `className`, `style` | CSS classes and inline styles on the root SVG. Use `class` and `style` in Vue, SolidJS and Svelte.                |
| `ariaLabel`          | Accessible name for the SVG. If the avatar conveys status, describe it in words, such as "Assistant is thinking". |

### Presets

| Prop         | Accepted names                                                                                                                                                        |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shape`      | `circle`, `pebble`, `squircle`, `capsule`, `triangle`, `hexagon`, `cloud`, `droplet`, `square`, `diamond`, `pentagon`, `ghost`, `jellyfish`, `octopus`                |
| `color`      | `ink`, `cream`, `brown`, `red`, `orange`, `amber`, `green`, `turquoise`, `blue`, `purple`, `pink`, `gray`                                                             |
| `expression` | `neutral`, `attentive`, `surprised`, `excited`, `happy`, `laughing`, `angry`, `sad`, `scared`, `wary`, `confused`, `curious`, `proud`, `shy`, `unimpressed`, `sleepy` |

To build a picker, import `SHAPES`, `COLORS`, and `EXPRESSIONS` from the flat entry for your environment. Pass each item's `id` to the corresponding prop. Each color also has a `hex` value.

A custom `BotExpression` defines head orientation (`gaze`), eye spacing (`split`), and the shape of each eye (`eyes`). Give it a string `id` and pass a new object when the face changes.

### Flat colors

On `BloubBot`, `paper` sets the color behind the eyes and affects distant particles. It accepts CSS colors and defaults to `#f9f9f9`. Match it to the background to make the eyes look like cutouts.

### Plush characters and transitions

On `PlushBot`, a `character` supplies the artwork and default face, overriding `shape` and `color`. You can still set `expression`. See the [component licenses](../LICENSE) for plush usage terms.

| Prop         | Options                                                                                                                                         |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `character`  | `nexo`, `vita`, `cloe`, `malu`, `yoshi`, `fred`. Omit it to customize the body.                                                                 |
| `eyeScale`   | Override [automatic sizing](#small-plush-avatars) with a multiplier for eye size and spacing.                                                   |
| `transition` | Animation when changing the character, shape, or color. Choose `flip` (default), `pop`, `warp`, or `dissolve`. Use `cut` to skip the animation. |

The current avatar stays visible until the new body and eye textures are ready. If a replacement fails to load, the current avatar stays in place. Only `warp` uses WebGL 2. If WebGL initialization fails, the avatar switches without animating.

The plush entry exports `PLUSH_CHARACTERS` with each preset's details. `PLUSH_SHAPES`, `PLUSH_TRANSITIONS`, and `PLUSH_STATES` are arrays of IDs.

### Small plush avatars

Pass the display width in CSS pixels as `size`. For example, `<PlushBot shape="ghost" size={24} />` widens the default eyes by 22%. Resizing with CSS alone leaves the proportions unchanged.

In `idle` and `thinking`, `PlushBot` widens both eyes and adds a little height without changing their spacing. This applies only to tinted shapes with two narrow eyes. Character presets and custom `BotExpression` objects keep their proportions.

| Display width         | Extra eye width |
| --------------------- | --------------: |
| Up to 20 px           |             34% |
| Over 20 through 32 px |             22% |
| Over 32 through 70 px |             15% |
| Over 70 px or omitted |              0% |

Set `eyeScale` to override automatic sizing. Use `1` for the original proportions, `1.2` to increase eye size and spacing by 20%, or `0` to hide the eyes.

## Animation states

Set `state` to one animation at a time. The default is `idle`. To return to the resting face after a gesture, change the state back to `idle` or use a [flat animation cycle](#flat-animation-cycles).

| State                    | Style | What you see                                                                                   |
| ------------------------ | ----- | ---------------------------------------------------------------------------------------------- |
| `idle`                   | Both  | The avatar rests with its selected expression.                                                 |
| `thinking`               | Both  | The flat avatar turns into three pulsing dots. The plush avatar shows the dots above its head. |
| `wink`                   | Both  | One eye closes.                                                                                |
| `wide`                   | Both  | Both eyes open wide.                                                                           |
| `notify`                 | Both  | A blue badge appears.                                                                          |
| `alert`, `exclaim`       | Flat  | The avatar becomes a tilted, shaking exclamation mark or an upright one.                       |
| `sleep`                  | Flat  | The avatar shrinks to a bouncing dot.                                                          |
| `egg`, `hexagon`, `play` | Flat  | The body becomes an egg, a hexagon, or a triangular play button.                               |
| `orbit`, `swirl`         | Flat  | Rings surround a spinning triangle in `orbit` or the selected shape in `swirl`.                |
| `burst`, `comet`         | Flat  | The avatar shrinks and reappears amid particles or comet trails.                               |
| `asleep`                 | Plush | The eyes close and Zs float above the avatar.                                                  |
| `failed`                 | Plush | The avatar shakes its head as it changes to a sad expression.                                  |

`BloubBot` uses your `expression` in `idle` and `swirl`. `PlushBot` uses it in `idle` and `thinking`. Other states supply their own faces. In the exported `STATES` array, `baseFace` and `baseBody` indicate whether each flat state uses your expression and shape.

## Motion and still frames

Both components accept these controls. Time values are in seconds.

| Prop           | Effect                                                                                                       |
| -------------- | ------------------------------------------------------------------------------------------------------------ |
| `follow`       | Track a mouse or pen in `idle`. Flat avatars can also follow in `swirl`.                                     |
| `paused`       | Stop advancing the cycle and let transitions settle. Pointer tracking can still move the avatar.             |
| `frozenAt`     | Show a fixed pose at a time within the current state. This stops the clock and skips plush body transitions. |
| `initialPhase` | Start at an offset within the state or cycle. Read once on mount and ignored when `frozenAt` is set.         |
| `fps`          | Limit frames per second. Omit it or pass 0 to follow the display refresh rate.                               |
| `autoPause`    | Pause offscreen or in a hidden tab by default. Set to `false` to keep running.                               |

For a still preview or a reduced motion setting, use `frozenAt`. The `POSES` export gives a suggested time for each flat state.

```tsx
import { BloubBot, POSES } from '@meowsora/bloub-react'

function WinkPreview() {
  return <BloubBot state="wink" frozenAt={POSES.wink} size={96} />
}

export { WinkPreview }
```

## Flat animation cycles

Pass `playing` to `BloubBot` to loop the built-in sequence. To choose the order and timing, pass an array of blocks to `cycle`. Each block has a state and a positive duration in seconds, including the transition into that state. Use `makeBlock` for the state's default duration.

```tsx
import { BloubBot, makeBlock } from '@meowsora/bloub-react'

const cycle = [makeBlock('idle'), { state: 'thinking', duration: 3 }, makeBlock('wink')] as const

function LoopingAvatar() {
  return <BloubBot size={96} cycle={cycle} playing />
}

export { LoopingAvatar }
```

`defaultCycle().blocks` returns the built-in blocks in `SEQUENCE` order. You can add `swirl` to a custom cycle.

Passing `cycle={[]}` resets progress to zero and displays the selected `state`, which defaults to `idle`. When you supply blocks again, playback starts at the selected `block` or the first block if the index is missing or invalid.

### Playback controls

- Set `playing={false}` to stay on the current block while its animation continues. Use `paused` to let the avatar come to rest.
- Change `block` to jump to a zero-based index. Set `elapsed` to start partway through a block on mount or when playback resumes. Changing `elapsed` alone leaves the current position unchanged.
- Use `onBlockChange`, `onStateChange`, and `onElapsedChange` to display the current block, animation, and elapsed seconds within the block.
- To build a timeline, use `totalDuration(cycle)` for its length, `offsetOf(cycle, index)` for a block's start, and `blockAt(cycle, seconds)` to locate a time. `blockAt` wraps in either direction.

In React, pass a ref of type `BloubBotRef` to access the root `svg` and two playback methods. In vanilla JavaScript, access these directly on the instance. Vue exposes them on a template ref.

| Method                | Effect                                                                                                     |
| --------------------- | ---------------------------------------------------------------------------------------------------------- |
| `seek(index, offset)` | Move live playback to a block and an optional offset in seconds. The offset defaults to 0.                 |
| `renderAt(seconds)`   | Preview a frame at a time in the cycle without moving the clock. The next live frame replaces the preview. |

### Custom gaze and rendering

Pass a `gaze` function that maps elapsed seconds to a `Look`. For a full turn, pass the built-in `spinLook` function. Active pointer tracking takes priority over the script.

Use `layer` to replace the body, eyes, particles, and badge with your own SVG content. Orbit paths still pass behind and in front of that content. The layer receives a `BotLayerContext` with `frame()` for geometry, `time()` for the displayed frame, and `clock()` for live playback.

To sample geometry in plain TypeScript, import `BotEngine` from `@meowsora/bloub-core` and call `sample(seconds)`. It returns a `BotFrame` without advancing an internal clock. If a transition continues while playback is paused, call `setPoseTime(elapsed, now)` to restore the pose's elapsed seconds at the current time without restarting the transition.

## Vanilla playback

Pass a container element as `target` to `new BloubBot()` or `new PlushBot()`. Each instance appends its own `svg` to the container. Use `className` for CSS classes and a CSS string for `style`. Call `update()` with just the options that changed. Pass `undefined` to clear an option, for example to resume after a frozen frame.

```js
import { BloubBot } from '@meowsora/bloub'

const bot = new BloubBot({
  target: document.getElementById('avatar'),
  size: 96,
  playing: true,
  frozenAt: 1,
})

bot.update({ frozenAt: undefined })
bot.seek(1, 0.5)
```

For a custom flat avatar, pass `layer(context, group)`. Bloub calls it on each frame with a `BotLayerContext` and a persistent SVG `<g>`. Create your child elements once, then update their attributes. Call `destroy()` to stop animation, release listeners and remove the instance's SVG.

For HTML initialization, `createAvatars()` reads the shape from `data-bloub`. It also accepts `data-color`, `data-expression`, `data-state`, `data-size`, `data-follow` and `aria-label`. Omit `data-follow` or set it to `"false"` to disable pointer tracking.

## Vue playback and slots

The Vue entries export the same presets and engine helpers as the React entries. In templates, use `:frozen-at="1"`, `:eye-scale="0"` and other numeric bindings with `:` so Vue passes numbers. Listen to `@state-change`, `@block-change` or `@elapsed-change` for playback updates.

```vue
<script setup lang="ts">
import { ref, useTemplateRef } from 'vue'
import { BloubBot } from '@meowsora/bloub-vue'
import type { BloubBotRef, StateId } from '@meowsora/bloub-vue'

const avatar = useTemplateRef<BloubBotRef>('avatar')
const current = ref<StateId>('idle')
</script>

<template>
  <BloubBot ref="avatar" playing @state-change="current = $event" />
  <button @click="avatar()?.seek(1)">Jump to thinking</button>
  <output>{{ current }}</output>
</template>
```

The template ref exposes `svg`, `seek(index, offset?)` and `renderAt(seconds)`. For custom rendering, use the named `layer` slot. It receives a `BotLayerContext` and replaces the default body and decorations while keeping the orbit paths.

```vue
<BloubBot state="orbit" color="purple">
  <template #layer="{ frame, ink }">
    <path :d="frame().bodyPath" :fill="ink()" />
  </template>
</BloubBot>
```

## SolidJS playback

Use Solid 2 and the `@solidjs/web` JSX types. Pass a callback to `ref` on `BloubBot` to receive a `BloubBotRef` with `svg`, `seek` and `renderAt`. On `PlushBot`, the ref receives the SVG itself. For a browser-only custom flat layer, draw into the persistent group supplied to `layer(context, group)`.

```tsx
import { createSignal } from 'solid-js'
import { BloubBot } from '@meowsora/bloub-solid'
import type { BloubBotRef } from '@meowsora/bloub-solid'

function Timeline() {
  const [avatar, setAvatar] = createSignal<BloubBotRef>()

  return (
    <>
      <BloubBot playing ref={setAvatar} />
      <button onClick={() => avatar?.seek(1)}>Jump to thinking</button>
    </>
  )
}

export { Timeline }
```

For SSR, use `renderToString` and `hydrate` from `@solidjs/web` with the same initial props.

## Svelte playback

In Svelte 5, use `bind:this` to access `svg`, `seek` and `renderAt` on a flat avatar. A plush avatar exposes `svg`. Pass callbacks such as `onStateChange` as props. Use `layer(context, group)` to draw a custom flat layer in the browser.

```svelte
<script lang="ts">
  import { BloubBot } from '@meowsora/bloub-svelte'
  import type { BloubBotRef, StateId } from '@meowsora/bloub-svelte'

  let avatar: BloubBotRef
  let state = $state<StateId>('idle')
</script>

<BloubBot bind:this={avatar} playing onStateChange={(next) => state = next} />
<button onclick={() => avatar.seek(1)}>Jump to thinking</button>
<output>{state}</output>
```

SvelteKit and the Svelte Vite plugin compile the components for your app. A Node server can use `render` from `svelte/server` directly with the package's server entry.

## Server rendering and plush assets

In vanilla JavaScript, call `BloubBot.renderToString(options)` or `PlushBot.renderToString(options)` to produce static inline SVG without a DOM. Omit `target` and the browser-only `layer` callback. To animate the same avatar in the browser, remove the static SVG before mounting a new instance.

```js
import { BloubBot } from '@meowsora/bloub'

const svg = BloubBot.renderToString({ shape: 'ghost', state: 'wink', frozenAt: 0.5 })
```

Use Vue’s `createSSRApp` with the same initial props on the server and client. In React, you can render both avatars directly from a React Server Component. The engine, cycle helpers, and preset data also work on the server. For refs and function props such as `gaze`, `layer`, and playback callbacks, use a Client Component.

`BloubBot` renders its SVG directly in the initial HTML. `PlushBot` renders an SVG placeholder by default and loads the textures after hydration. The bundled WebP files use `new URL(..., import.meta.url)`, which bundlers such as Vite resolve at build time.

To include a plush preset in the initial HTML, serve the textures from the installed package at a public URL such as `/avatars/`. Pass that URL, including the trailing slash, to `assetBase`.

| Environment | Texture directory                                        |
| ----------- | -------------------------------------------------------- |
| Vanilla JS  | `node_modules/@meowsora/bloub/dist/plush/assets/`        |
| React       | `node_modules/@meowsora/bloub-react/dist/plush/assets/`  |
| Vue         | `node_modules/@meowsora/bloub-vue/dist/plush/assets/`    |
| SolidJS     | `node_modules/@meowsora/bloub-solid/dist/plush/assets/`  |
| Svelte      | `node_modules/@meowsora/bloub-svelte/dist/plush/assets/` |

```tsx
import { PlushBot } from '@meowsora/bloub-react/plush'

function ServerAvatar() {
  return <PlushBot character="nexo" assetBase="/avatars/" size={96} />
}

export { ServerAvatar }
```

For this example, the browser should be able to load `/avatars/nexo-body.webp`. Custom shapes still need the browser to tint their textures. If tinting fails, the avatar keeps its last loaded body or falls back to a flat silhouette on the first load.

When hosting images on another origin, allow anonymous CORS requests for tinting and live `warp` transitions. A frozen preset uses ordinary SVG images even when `transition="warp"`.
