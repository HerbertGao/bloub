# Bloub engineering guidelines

Bloub is an independent React library with a local playground. Keep changes focused, readable and easy to verify.

Use English throughout the repository, including documentation, comments, identifiers, filenames, tests, UI text and accessible labels.

## Package boundaries

- Keep `@meowsora/bloub` and `@meowsora/bloub/plush` usable in browsers and on the server. A flat-only build must exclude plush code and images.
- Keep React external and use the same React version range in `devDependencies` and `peerDependencies`. Keep the public exports, TypeScript declarations and README examples in sync.
- Keep engine calculations independent of React, the DOM and wall-clock time. Preserve measured constants when refactoring.
- Compile the library with `tsconfig.lib.json`. Use relative imports ending in `.js` inside `src/` so Node can resolve the emitted modules.
- Keep the Vite configuration, preview code and labels in `playground/`. Reuse the public identifiers for display labels.
- Regenerate `src/plush/assets.ts` with `pnpm assets` after changing WebP files or the generator in `tools/assets.ts`.
- Preserve the original MIT license and upstream attribution.

## TypeScript and JavaScript

- Put imports at the top. Use `import type` for type-only imports. Group file-level types and interfaces below the imports and above runtime code.
- Document public APIs with English JSDoc on their declarations. Include units, defaults and examples when useful. Use `//` for internal implementation notes.
- Prefer named function declarations for components and helpers. Use arrows for inline callbacks and closures that depend on lexical `this` or type narrowing.
- Always use braces and multiline bodies for `if`, `else` and loops, even for a single statement.
- Leave exactly one blank line between function definitions, including nested functions, components and methods. Keep leading comments attached to their functions.
- Separate consecutive multiline declarations and distinct steps with one blank line. Keep related short declarations together.
- Declare values and types locally. Group all exports at the end of the file, with `export { ... }` before `export type { ... }`.
- Prefer named exports. When a tool requires a default export, declare the value first and end the file with `export default config` or the appropriate identifier.
- Write configuration objects across multiple lines, one property per line. Expand nested objects even when they have a single property.
- Apply these rules to new and changed code, tests, generated templates and examples. Leave unrelated code alone.

## Development and verification

- Use the pnpm version pinned in `package.json`. Install with `pnpm install --frozen-lockfile` and start the playground with `pnpm dev`.
- Manage dependencies with pnpm. Choose compatible stable versions and commit the resulting lockfile with dependency changes.
- Run `pnpm verify` after code or configuration changes. It checks formatting, lint, types, unit tests, the playground and an installed npm tarball.
- Run `pnpm test:package` for focused packaging work. It uses `npm pack` to exercise `prepack`, then checks the installed package in a temporary project using the files in `tests/`. Build the flat and plush examples separately to check asset isolation.
- Keep `prepack` limited to building the library. Running `verify` there would start another pack operation.
- Keep build output, tarballs and temporary projects out of Git. Publish only on an explicit request.
