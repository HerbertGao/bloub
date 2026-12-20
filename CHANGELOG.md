# Changelog

## Unreleased

- Added Vue 3.5 support through `@meowsora/bloub-vue` and `@meowsora/bloub-vue/plush`, including server rendering, playback controls and the `layer` slot.
- Moved shared animation and texture playback into pnpm workspace packages. React imports, props, ref controls and public asset paths are unchanged.
- Added a React and Vue switch to the playground.

## 2.0.1

Bloub now builds with TypeScript 7.1.2. The JavaScript, type declarations, and avatar textures are unchanged from 2.0.0.

## 2.0.0

### License change for plush avatars

The React API is unchanged. If you use `PlushBot`, review the [license scope](https://github.com/meowsora/bloub/blob/v2.0.0/LICENSE) before upgrading.

New contributions to `@meowsora/bloub/plush` use [PolyForm Noncommercial 1.0.0](https://github.com/meowsora/bloub/blob/v2.0.0/LICENSE-PLUSH.md). The flat entry and shared engine remain under MIT. Earlier MIT grants still cover releases through 1.0.0, including the original textures.

### Appearance

- On custom shapes, `PlushBot` widens narrow eyes when `size` is 70 px or less. Set `eyeScale={1}` to keep their original size.
- The neutral gaze on custom shapes shifts closer to the center.
- Tinted fur has deeper shadows and less haze around the edges.

## 1.0.0

The first stable React release includes `BloubBot` for flat avatars and `PlushBot` for textured avatars.

- Both components round SVG values to prevent hydration mismatches in particles and eyes.
- `PlushBot` skips eye textures when a custom eye rounds to zero width or height.
