# Bloub

Bloub renders animated SVG avatars in vanilla JavaScript, React, Vue 3, SolidJS 2 and Svelte 5. Change the animation state to make an avatar wink, follow the pointer, or show a badge when a new message arrives.

[Try the playground](https://bloub.meowsora.com/) · [Avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) · [Changelog](https://github.com/meowsora/bloub/blob/main/CHANGELOG.md) · [Vanilla on npm](https://www.npmjs.com/package/@meowsora/bloub) · [React on npm](https://www.npmjs.com/package/@meowsora/bloub-react) · [Vue on npm](https://www.npmjs.com/package/@meowsora/bloub-vue) · [SolidJS on npm](https://www.npmjs.com/package/@meowsora/bloub-solid) · [Svelte on npm](https://www.npmjs.com/package/@meowsora/bloub-svelte)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/meowsora/bloub/main/docs/avatars-dark.webp" />
  <img src="https://raw.githubusercontent.com/meowsora/bloub/main/docs/avatars.webp" alt="Flat avatars above plush avatars in the idle, thinking, wink, wide, and notify states." />
</picture>

## Installation

Choose one package. The vanilla package runs without a framework. Each framework adapter declares its own peer dependencies.

| Environment      | Install                              | Flat entry               | Plush entry                    |
| ---------------- | ------------------------------------ | ------------------------ | ------------------------------ |
| Vanilla JS       | `npm install @meowsora/bloub`        | `@meowsora/bloub`        | `@meowsora/bloub/plush`        |
| React `^19.3.1`  | `npm install @meowsora/bloub-react`  | `@meowsora/bloub-react`  | `@meowsora/bloub-react/plush`  |
| Vue `^3.5.0`     | `npm install @meowsora/bloub-vue`    | `@meowsora/bloub-vue`    | `@meowsora/bloub-vue/plush`    |
| SolidJS `^2.0.0` | `npm install @meowsora/bloub-solid`  | `@meowsora/bloub-solid`  | `@meowsora/bloub-solid/plush`  |
| Svelte `^5.63.0` | `npm install @meowsora/bloub-svelte` | `@meowsora/bloub-svelte` | `@meowsora/bloub-svelte/plush` |

Choose `BloubBot` for flat shapes or `PlushBot` for soft textures. Both render SVG and include TypeScript definitions. Importing only `BloubBot` keeps the plush code and images out of your bundle.

### Upgrading React from 2.x

Replace the `@meowsora/bloub` dependency with `@meowsora/bloub-react`. Change imports from `@meowsora/bloub` to `@meowsora/bloub-react` and from `@meowsora/bloub/plush` to `@meowsora/bloub-react/plush`. Component props, refs and playback methods stay the same. If you copy textures in a build script, use `node_modules/@meowsora/bloub-react/dist/plush/assets/`.

## Vanilla JavaScript

Add `<div id="avatar"></div>` and `<div id="plush"></div>` to the page. Run this module after the elements exist.

```js
import { BloubBot } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'

const bot = new BloubBot({
  target: document.getElementById('avatar'),
  shape: 'ghost',
  color: 'purple',
  expression: 'curious',
  size: 96,
  follow: true,
})

const plush = new PlushBot({
  target: document.getElementById('plush'),
  character: 'nexo',
  size: 96,
})

bot.update({ state: 'thinking' })
plush.update({ character: 'vita', transition: 'pop' })
```

Call `bot.destroy()` and `plush.destroy()` when you remove the avatars. See [vanilla playback](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#vanilla-playback) for timelines and custom SVG layers.

### HTML without a bundler

Serve the contents of `node_modules/@meowsora/bloub/dist/` at `/bloub/`. Keep the directory structure so the browser can load the shared runtime and textures. Use `/bloub/browser.js` for flat avatars and `/bloub/plush/browser.js` for plush avatars.

```html
<div data-bloub="ghost" data-color="purple" data-size="96" data-follow></div>
<script type="module">
  import { createAvatars } from '/bloub/browser.js'

  const avatars = createAvatars()
</script>
```

`createAvatars(root)` finds flat avatars inside `root` (the document by default) and returns only the newly created instances. You can call it again after inserting more HTML.

## Vue

Use a reactive prop to switch the animation. Both components forward `class` and `style` to the root SVG.

```vue
<script setup lang="ts">
import { ref } from 'vue'
import { BloubBot } from '@meowsora/bloub-vue'
import { PlushBot } from '@meowsora/bloub-vue/plush'

const thinking = ref(false)
</script>

<template>
  <button @click="thinking = !thinking">Toggle thinking</button>
  <BloubBot shape="ghost" color="purple" :size="96" :state="thinking ? 'thinking' : 'idle'" follow />
  <PlushBot character="nexo" :size="96" :state="thinking ? 'thinking' : 'idle'" />
</template>
```

See [Vue playback and slots](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#vue-playback-and-slots) for imperative controls, events and custom SVG. Review the [plush license terms](#license-and-credits) before using textured avatars.

## React

### Animate a flat avatar

Use `state` to show when a chat assistant is thinking. This ghost follows the pointer while idle and turns into three pulsing dots while the assistant prepares a reply.

```tsx
import { BloubBot } from '@meowsora/bloub-react'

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

### Use a plush character

Choose a `character` or pair `shape` with `color` to tint a bundled WebP texture. In `thinking`, the dots float above the character. Check the [plush license terms](#license-and-credits) before use.

```tsx
import { PlushBot } from '@meowsora/bloub-react/plush'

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

For [small custom shapes](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#small-plush-avatars), pass the display width in CSS pixels as `size` so narrow eyes stay visible.

## SolidJS

Use Solid 2 with `solid-js` and `@solidjs/web`. Pass signals directly in JSX expressions.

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

## Svelte

Use Svelte 5 runes to update the animation. Both components accept `class` and a CSS string for `style`.

```svelte
<script lang="ts">
  import { BloubBot } from '@meowsora/bloub-svelte'
  import { PlushBot } from '@meowsora/bloub-svelte/plush'

  let thinking = $state(false)
</script>

<button onclick={() => thinking = !thinking}>Toggle thinking</button>
<BloubBot shape="ghost" size={96} state={thinking ? 'thinking' : 'idle'} follow />
<PlushBot character="nexo" size={96} />
```

## Control motion

- Set `state` to select an animation. Both styles support `idle`, `thinking`, `wink`, `wide`, and `notify`.
- Use `paused` to let transitions settle. Pointer tracking stays active. For a still image, use `frozenAt={1}` to show the pose one second into the animation.
- Add `playing` to `BloubBot` to loop the built-in sequence, or pass `cycle` with `playing` to loop your own sequence.

See the [preset list](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#presets), [custom cycle example](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#flat-animation-cycles), and [server rendering guide](https://github.com/meowsora/bloub/blob/main/docs/avatars.md#server-rendering-and-plush-assets).

## Contributing

See the [contributing guide](https://github.com/meowsora/bloub/blob/main/CONTRIBUTING.md) to run the playground locally, report a bug, or submit a change.

## License and credits

The [MIT license](https://github.com/meowsora/bloub/blob/main/LICENSE) covers the flat entry and shared engine. New plush contributions across all adapters use [PolyForm Noncommercial 1.0.0](https://github.com/meowsora/bloub/blob/main/LICENSE-PLUSH.md). Earlier MIT grants remain in effect for releases through `@meowsora/bloub` 1.0.0, including the original textures.

Bloub adapts Jérémy Perret’s [Bloub v0.7.0](https://github.com/NorbertBodziony/bloub/tree/4194610ee60664a7497c1055d2215e8f0f65b92f) code, animation data, and plush artwork. Fur contrast, edge fading, and eye sizing follow the [MIT-licensed v0.7.1 update](https://github.com/NorbertBodziony/bloub/tree/220137d3522afa3e9b54c3c808b01c8c3f6b013a).
