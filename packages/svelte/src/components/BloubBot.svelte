<script lang="ts">
  import { onMount, untrack } from 'svelte'
  import { createFlatDom } from '@meowsora/bloub-core/internal/dom'
  import type { BloubBotProps } from '../props.js'

  const props: BloubBotProps = $props()
  const id = $props.id()

  function options() {
    return { ...props, className: props.class }
  }

  const avatar = createFlatDom(untrack(options), 'svelte-' + id)
  const initial = avatar.preview()
  const { seek, renderAt } = avatar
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

  export { svg, seek, renderAt }
</script>

<svg {...initial.attributes} bind:this={svg}>{@html initial.content}</svg>
