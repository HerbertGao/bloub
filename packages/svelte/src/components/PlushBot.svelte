<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { createPlushDom } from '@meowsora/bloub-plush/internal/dom'
  import { ASSET_URLS } from '#textures'
  import type { PlushBotProps } from '../props.js'

  const props: PlushBotProps = $props()
  const id = $props.id()

  function options() {
    return { ...props, className: props.class }
  }

  const avatar = createPlushDom(untrack(options), ASSET_URLS, 'svelte-' + id)
  const initial = avatar.preview()
  let svg: SVGSVGElement
  let mounted: ReturnType<typeof avatar.mount> | undefined

  onMount(() => {
    mounted = avatar.mount({ svg })
    return mounted.destroy
  })

  $effect(() => {
    const next = options()
    untrack(() => mounted?.update(next))
  })

  export { svg }
</script>

<svg {...initial.attributes} bind:this={svg}>{@html initial.content}</svg>
