# Upgrading React from 2.x to 3.x

The vanilla JavaScript package now uses the name `@meowsora/bloub`. React components moved to `@meowsora/bloub-react`. Props, refs and playback methods are unchanged.

```sh
npm uninstall @meowsora/bloub
npm install @meowsora/bloub-react
```

Use React `^19.3.1`. Update component, preset and type imports together.

```diff
- import { BloubBot } from '@meowsora/bloub'
- import { PlushBot } from '@meowsora/bloub/plush'
+ import { BloubBot } from '@meowsora/bloub-react'
+ import { PlushBot } from '@meowsora/bloub-react/plush'
```

If you copy WebP files for [server rendering](./ssr.md), change the source to `node_modules/@meowsora/bloub-react/dist/plush/assets/`. Keep the public URL and `assetBase` unchanged.
