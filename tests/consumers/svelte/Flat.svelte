<script lang="ts">
  import { BloubBot } from '@meowsora/bloub-svelte'
  import type { BloubBotRef, StateId } from '@meowsora/bloub-svelte'

  let avatar: BloubBotRef
  let state = $state<StateId>('idle')
</script>

<button onclick={() => state = 'thinking'}>Think</button>
<button onclick={() => avatar.seek(1)}>Seek</button>
<BloubBot bind:this={avatar} {state} shape="ghost" size={96} follow />
