# Contributing to Bloub

## Report a bug

Try to reproduce the issue in the [playground](https://bloub.meowsora.com/), then [open an issue](https://github.com/meowsora/bloub/issues). Include the component and props you used, what you expected, and what happened. For visual issues, a screenshot or short recording and your browser version help others reproduce the behavior.

## Run the playground locally

Use Node.js 26 to match CI and the pnpm version listed in `package.json`. Install dependencies and start the playground from the repository root.

```sh
pnpm install --frozen-lockfile
pnpm dev
```

Open the URL printed by Vite. The React playground renders both styles side by side. Select an animation to preview it, or select it again to replay it.

## Make a change

- `packages/core/` calculates animation frames and provides the shared player. Keep the engine independent of frameworks, the DOM and the system clock.
- `packages/plush/` contains the textures, presets and transitions. Run `pnpm assets` after changing the WebP files or `tools/assets.ts`.
- `packages/vanilla/`, `packages/react/`, `packages/vue/`, `packages/solid/` and `packages/svelte/` implement the public APIs for each environment.
- `playground/` contains the interactive React demo.
- Component and engine tests live alongside the source. Run `pnpm build` to build the workspace in dependency order. The examples in `tests/vanilla/`, `tests/react/`, `tests/vue/`, `tests/solid/` and `tests/svelte/` exercise the packed adapters in isolated projects.

For public API changes, update the types, [README](./README.md), and [avatar reference](./docs/avatars.md) together. Add a focused regression test for a bug fix.

Describe user-visible changes under `## Unreleased` in the [changelog](./CHANGELOG.md). Include any steps users need to take when upgrading.

## Licensing

Read the [component licenses](./LICENSE) before contributing. New plush contributions use [PolyForm Noncommercial 1.0.0](./LICENSE-PLUSH.md). The flat entry and shared engine remain under MIT. Keep shared code independent of plush modules. Record the source and license of any new artwork.

## Submit a pull request

Run `pnpm verify` before submitting. With Chrome installed, use `BLOUB_BROWSER=1 pnpm verify` to run the same browser checks as CI. It checks formatting, linting, types, tests, and the playground build. It also checks server rendering and type declarations, checks that vanilla needs no framework and each adapter installs only its own framework and checks that flat builds exclude plush code and images.

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/) and write commit messages in English. In your pull request, describe the behavior that changed and how you verified it. Include a visual comparison for changes to appearance or motion.

## Prepare a release

Set the same version in the root and all workspace manifests. Move the release notes under a heading that matches that version, such as `## 1.2.0` or `## 1.2.0-rc.1`. Use `###` for subsections. Keep `## Unreleased` at the top for future changes.

Run `node tools/release-notes.ts` to preview the entry. When you push the matching tag (for example, `v1.2.0`), CI runs the full verification suite, packs each workspace with pnpm to resolve its local dependencies, then publishes the verified tarballs in dependency order. If publishing stops partway through, rerun the workflow for the same tag. It skips versions with matching integrity and stops on a conflict. The GitHub Release uses the same notes and links to the full diff.
