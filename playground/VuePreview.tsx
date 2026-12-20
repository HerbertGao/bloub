import { useId, useLayoutEffect, useRef, useState } from 'react'
import { createApp, h, shallowRef } from 'vue'
import type { VNode } from 'vue'
import { BloubBot } from '@meowsora/bloub-vue'
import type { BloubBotProps } from '@meowsora/bloub-vue'
import { PlushBot } from '@meowsora/bloub-vue/plush'
import type { PlushBotProps } from '@meowsora/bloub-vue/plush'

// Keep the same Vue instance when a playground control changes.
function vuePreview<Props extends object>(render: (props: Props) => VNode) {
  return function VuePreview(props: Props) {
    const host = useRef<HTMLDivElement>(null)
    const prefix = useId()
    const [current] = useState(() => shallowRef(props))

    useLayoutEffect(() => {
      current.value = props
    }, [current, props])

    useLayoutEffect(() => {
      const app = createApp(() => render(current.value))
      app.config.idPrefix = prefix
      app.mount(host.current!)

      return () => app.unmount()
    }, [current, prefix])

    return <div ref={host} className="vue-preview" />
  }
}

const VueFlat = vuePreview((props: BloubBotProps) => h(BloubBot, { ...props }))
const VuePlush = vuePreview((props: PlushBotProps) => h(PlushBot, { ...props }))

export { VueFlat, VuePlush }
