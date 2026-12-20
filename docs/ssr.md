# Server rendering

`BloubBot` renders its SVG directly in the initial HTML. `PlushBot` renders an SVG placeholder by default and loads the textures after hydration. The bundled WebP files use `new URL(..., import.meta.url)`, which bundlers such as Vite resolve at build time.

## Vanilla JavaScript

In vanilla JavaScript, call `BloubBot.renderToString(options)` or `PlushBot.renderToString(options)` to produce static inline SVG without a DOM. Omit `target` and the browser-only `layer` callback. To animate the same avatar in the browser, remove the static SVG before mounting a new instance.

```js
import { BloubBot } from '@meowsora/bloub'

const svg = BloubBot.renderToString({ shape: 'ghost', state: 'wink', frozenAt: 0.5 })
```

## Frameworks

Use the same initial props on the server and client.

- **React** can render both avatars in a Server Component. Use a Client Component for refs, `gaze`, `layer` and playback callbacks.
- **Vue** uses `createSSRApp` for hydration.
- **SolidJS** uses `renderToString` and `hydrate` from `@solidjs/web`.
- **Svelte** supports `render` from `svelte/server`. SvelteKit compiles the components for your app.

## Hosting textures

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
