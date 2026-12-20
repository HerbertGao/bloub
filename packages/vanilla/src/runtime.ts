import type { Player } from '@meowsora/bloub-core/runtime'
import { patch, release, uniqueId } from './svg.js'
import type { SvgNode } from './svg.js'

/** DOM options common to both avatar styles. */
interface Appearance {
  /** CSS classes for the root SVG. */
  className?: string
  /** Inline CSS for the root SVG. */
  style?: string
}

/** Mount an avatar inside this element, preserving existing content. */
interface MountOptions {
  /** The container that will receive the SVG. */
  target: Element
}

interface FrameRenderer<Props, Frame> {
  render(props: Props, frame: Frame, uid: string): SvgNode
  // Return true to redraw once if a browser capability is unavailable.
  afterRender?(): boolean
  dispose?(): void
}

function attributes(props: Appearance) {
  return {
    class: props.className,
    style: props.style,
  }
}

function mount<Props extends { frozenAt?: number }, Frame>(
  target: Element,
  initial: Props,
  player: Player<Props, Frame>,
  renderer: FrameRenderer<Props, Frame>,
) {
  if (!target || target.nodeType !== 1) {
    throw new TypeError('Bloub requires a target element')
  }

  const uid = uniqueId()
  let props = initial
  let tree = renderer.render(props, player.frame(), uid)
  const svg = patch(target, tree) as SVGSVGElement
  target.appendChild(svg)
  let destroyed = false
  let stopObserving: (() => void) | undefined

  function draw() {
    if (destroyed) {
      return
    }

    const next = renderer.render(props, player.frame(), uid)
    patch(target, next, tree)
    tree = next
    if (renderer.afterRender?.()) {
      draw()
    }
  }

  function observe() {
    stopObserving?.()
    stopObserving = props.frozenAt === undefined ? player.observe(svg) : undefined
  }

  const unsubscribe = player.subscribe(draw)
  const unmount = player.mount(svg)
  observe()

  function update(changes: Partial<Props>) {
    if (destroyed) {
      return
    }

    const frozen = props.frozenAt !== undefined
    props = { ...props, ...changes }
    const before = tree
    player.update(props)

    if (frozen !== (props.frozenAt !== undefined)) {
      observe()
    }

    // Color, label and size changes can leave the sampled frame untouched.
    if (before === tree) {
      draw()
    }
  }

  function destroy() {
    if (destroyed) {
      return
    }

    destroyed = true
    unsubscribe()
    stopObserving?.()
    unmount()
    renderer.dispose?.()
    release(tree)
    svg.remove()
  }

  return { svg, update, destroy, active: () => !destroyed }
}

export { attributes, mount }
export type { Appearance, MountOptions }
