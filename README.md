# @meowsora/bloub

Animated avatars for React. `BloubBot` draws a flat SVG avatar. `PlushBot` adds texture using WebP images. Both entry points support browser and server rendering and include TypeScript declarations.

## Installation

The React peer range is `^19.3.1`. For a web app, use matching versions of React and React DOM.

Once the package is available on npm, install it with npm or pnpm.

```sh
npm install @meowsora/bloub
```

```sh
pnpm add @meowsora/bloub
```

To try a local build, run `pnpm build` in this repository, then run `npm pack --pack-destination /path/to/output` with an existing directory outside the repository. In the consuming app, run `pnpm add /path/to/output/meowsora-bloub-0.1.0.tgz`.

## Quick start

```tsx
import { BloubBot } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'

function Avatars() {
  return (
    <>
      <BloubBot shape="ghost" expression="curious" color="purple" size={96} state="idle" />
      <PlushBot shape="octopus" expression="happy" color="#3b93f0" size={96} state="thinking" />
    </>
  )
}

export { Avatars }
```

For a flat avatar, import only from `@meowsora/bloub`. The npm package includes all the images, but Vite leaves them out of flat-only browser builds.

## Common props

| Prop                                  | Behavior                                                                          |
| ------------------------------------- | --------------------------------------------------------------------------------- |
| `shape`, `expression`, `color`        | Choose the silhouette, expression and color. Colors also accept `#rrggbb` values. |
| `size`                                | Set the SVG width and height in pixels.                                           |
| `state`                               | Choose an animation such as `idle`, `thinking`, `wink`, `wide` or `notify`.       |
| `fps`, `autoPause`                    | Limit the frame rate. Avatars pause offscreen or in a hidden tab by default.      |
| `paused`, `frozenAt`                  | Pause after a transition finishes or render a fixed time in seconds.              |
| `follow`, `initialPhase`              | Follow the pointer or give each avatar a different starting offset.               |
| `className`, `style`, `ariaLabel`     | Set CSS classes, inline styles and an accessible name.                            |
| `character`, `eyeScale`, `transition` | Choose a plush preset, adjust its eyes or change the transition between looks.    |
| `assetBase`                           | Set the public directory for plush images. Include the trailing slash.            |

The main entry exports `SHAPES`, `EXPRESSIONS`, `COLORS` and `STATES`. The plush entry exports `PLUSH_SHAPES`, `PLUSH_CHARACTERS`, `PLUSH_STATES` and `PLUSH_TRANSITIONS`. See `docs/avatars.md` in the source repository for the full list of options and rendering details.

### Looping a sequence

This flat avatar starts idle, thinks, winks and repeats.

```tsx
import { BloubBot, makeBlock } from '@meowsora/bloub'

const cycle = [makeBlock('idle'), makeBlock('thinking'), makeBlock('wink')]

function Loop() {
  return <BloubBot size={96} cycle={cycle} playing />
}

export { Loop }
```

### Plush images and server rendering

Vite and other bundlers that support `new URL(..., import.meta.url)` process the plush images during the application build. By default, the server renders an SVG placeholder and the browser loads the images during hydration.

To include a preset character's body image in server-rendered HTML, copy the contents of `dist/package/assets/` from the installed package into a public directory such as `/avatars/`. Pass that URL to `assetBase`.

```tsx
<PlushBot character="nexo" assetBase="/avatars/" size={96} />
```

## Local development

Use Node.js 24 or 26 and the pnpm version pinned in `package.json`.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the [local playground](http://localhost:5190/) to compare flat and plush avatars side by side. Select a state to play it, or select it again to replay it. Click the hex value to pick a custom color. Choose a plush character or select **Match flat** to share the flat avatar's appearance. Use **Freeze** to inspect a representative frame.

| Command                 | Purpose                                                                                                               |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `pnpm check`            | Check TypeScript types.                                                                                               |
| `pnpm test`             | Run the unit tests.                                                                                                   |
| `pnpm build`            | Build the two ESM entries, declarations and images in `dist/package/`.                                                |
| `pnpm build:playground` | Build and check the playground. Run `pnpm preview` to view it.                                                        |
| `pnpm test:package`     | Build the library, install the tarball in a temporary React app and check types, server rendering and browser builds. |
| `pnpm verify`           | Check formatting, lint, types, unit tests, the playground and the installed package.                                  |
| `pnpm assets`           | Regenerate the asset manifest after changing WebP files.                                                              |

## Credits and license

`@meowsora/bloub` is an independently maintained React port of [Bloub v0.7.0](https://github.com/NorbertBodziony/bloub/tree/4194610ee60664a7497c1055d2215e8f0f65b92f) by Jérémy Perret. The original project supplied the animation data, implementation and plush images. The package includes the original MIT license and copyright notice in `LICENSE`.
