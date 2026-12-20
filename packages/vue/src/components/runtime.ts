import { h, onBeforeUnmount, onMounted, shallowRef, watch } from 'vue'
import type { PropType, ShallowRef, VNode, VNodeChild } from 'vue'
import type { BotExpression, ExpressionId, ShapeId } from '@meowsora/bloub-core'
import type { Player } from '@meowsora/bloub-core/runtime'

const commonProps = {
  size: Number,
  shape: String as PropType<ShapeId>,
  expression: [String, Object] as PropType<ExpressionId | BotExpression>,
  color: String,
  ariaLabel: String,
  frozenAt: Number,
  follow: Boolean,
  fps: Number,
  autoPause: {
    type: Boolean,
    default: true,
  },
  paused: Boolean,
  initialPhase: Number,
}

// Vue passes SVG attribute names through to the browser as written.
const names: Record<string, string> = {
  strokeLinecap: 'stroke-linecap',
  strokeLinejoin: 'stroke-linejoin',
  strokeWidth: 'stroke-width',
  stopColor: 'stop-color',
  fillOpacity: 'fill-opacity',
  colorInterpolationFilters: 'color-interpolation-filters',
  crossOrigin: 'crossorigin',
}

function svgNode(tag: string, attributes: Record<string, unknown>, ...children: VNodeChild[]): VNode {
  for (const key in attributes) {
    const name = names[key]

    if (name) {
      attributes[name] = attributes[key]
      delete attributes[key]
    }
  }

  return h(tag, attributes, children)
}

function usePlayer<Props extends { frozenAt?: number }, Frame>(
  getProps: () => Props,
  player: Player<Props, Frame>,
): { svg: ShallowRef<SVGSVGElement | undefined>; frame: ShallowRef<Frame> } {
  const svg = shallowRef<SVGSVGElement>()
  const frame = shallowRef<Frame>(player.frame())
  let stopObserving: (() => void) | undefined
  let unsubscribe: (() => void) | undefined
  let unmount: (() => void) | undefined

  function syncObserver() {
    stopObserving?.()
    stopObserving = svg.value && getProps().frozenAt === undefined ? player.observe(svg.value) : undefined
  }

  onMounted(() => {
    unsubscribe = player.subscribe(() => {
      frame.value = player.frame()
    })
    unmount = player.mount(svg.value!)
    syncObserver()
  })

  watch(getProps, (next, previous) => {
    player.update(next)

    if ((next.frozenAt === undefined) !== (previous.frozenAt === undefined)) {
      syncObserver()
    }
  })

  onBeforeUnmount(() => {
    unsubscribe?.()
    stopObserving?.()
    unmount?.()
  })

  return { svg, frame }
}

export { commonProps, svgNode, usePlayer }
