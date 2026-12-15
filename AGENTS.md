# Bloub development

This repository contains a standalone React 19 library and its local playground.

- Use the pnpm version in `package.json`. Start the playground with `pnpm dev`.
- Keep both public entry points independent. A flat-only import should exclude plush rendering and images.
- Keep engine calculations independent of React, the DOM and wall-clock time. Preserve measured constants when refactoring.
- Use English names in APIs, asset filenames, code and tests. Keep playground labels in `playground/labels.ts`.
- Regenerate `src/plush/assets.ts` with `pnpm assets` when the WebP files change.
- Run `pnpm run verify` to check formatting, lint, tests, builds and the installed package.
- Keep the upstream attribution and MIT license with the library.
