<script lang="ts">
  import { PlushBot } from '@meowsora/bloub-svelte/plush'
  import type { PlushCharacterId } from '@meowsora/bloub-svelte/plush'

  let character = $state<PlushCharacterId>('nexo')
</script>

<button onclick={() => character = 'vita'}>Switch</button>
<PlushBot {character} size={96} transition="warp" />
