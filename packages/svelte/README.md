# @meowsora/bloub-svelte

Animated SVG avatars for Svelte 5.63 and later in the Svelte 5 series.

```sh
npm install @meowsora/bloub-svelte
```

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

See the [avatar reference](https://github.com/meowsora/bloub/blob/main/docs/avatars.md) for playback and server rendering. Review the [plush license](https://github.com/meowsora/bloub/blob/main/LICENSE) before using textured avatars.
