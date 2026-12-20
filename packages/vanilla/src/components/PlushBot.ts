import { renderAvatar } from '@meowsora/bloub-core/runtime'
import type { BotLayerContext } from '@meowsora/bloub-core/runtime'
import { createPlushPlayer } from '@meowsora/bloub-plush'
import type { PlushProps } from '@meowsora/bloub-plush'
import { renderBody, bodyImage, warpCanvas } from '@meowsora/bloub-plush/internal/body'
import type { PlushBodyProps } from '@meowsora/bloub-plush/internal/body'
import { renderLayer, renderEye } from '@meowsora/bloub-plush/internal/layer'
import { createWarp } from '@meowsora/bloub-plush/internal/warp'
import type { Warp } from '@meowsora/bloub-plush/internal/warp'
import { ASSET_URLS } from '#textures'
import { attributes, mount } from '../runtime.js'
import type { Appearance, MountOptions } from '../runtime.js'
import { node, serialize, uniqueId } from '../svg.js'
import type { Child, SvgNode } from '../svg.js'

/** Texture, animation and root SVG options for the vanilla avatar. */
type PlushBotProps = PlushProps & Appearance

type PlushPlayer = ReturnType<typeof createPlushPlayer>

function createRenderer(player: PlushPlayer) {
  let active: { canvas: HTMLCanvasElement; change: PlushBodyProps['change'] } | undefined
  let renderer: Warp | null = null
  let failed: PlushBodyProps['change'] | undefined
  let pending: PlushBodyProps | undefined
  let canvas: HTMLCanvasElement | undefined

  function dispose() {
    renderer?.dispose()
    renderer = null
    active = undefined
  }

  function warp(body: PlushBodyProps) {
    if (failed === body.change || !body.change.textures) {
      return bodyImage(node, body.change.after)
    }

    pending = body

    return warpCanvas(
      node,
      (element: HTMLCanvasElement) => {
        canvas = element
      },
      body.size,
    )
  }

  function render(props: PlushBotProps, { view, frame }: ReturnType<PlushPlayer['frame']>, uid: string) {
    pending = undefined
    canvas = undefined

    if (failed !== view.change) {
      failed = undefined
    }

    function layer(context: BotLayerContext) {
      if (!view.ready) {
        return null
      }

      return renderLayer<Child>(
        node,
        context,
        view,
        (body) => renderBody<Child>(node, body, uid, () => warp(body)),
        (eye) => renderEye(node, eye),
      )
    }

    return renderAvatar<Child, SvgNode>(
      node,
      view.avatar,
      player,
      frame,
      uid,
      attributes(props),
      view.fallback ? undefined : layer,
    )
  }

  function afterRender() {
    if (active?.canvas !== canvas || active?.change !== pending?.change) {
      dispose()
    }

    if (!pending || !canvas) {
      return false
    }

    const { change, frame } = pending

    if (!renderer) {
      active = { canvas, change }
      renderer = createWarp(canvas, change.textures!, change.before.radii, change.after.radii)

      if (!renderer) {
        failed = change
        return true
      }
    }

    renderer.draw(frame.blend)
    return false
  }

  return { render, afterRender, dispose }
}

/** A textured SVG avatar that loads images and transitions between characters. */
class PlushBot {
  /** The SVG appended to the target. */
  readonly svg: SVGSVGElement

  /** Merge changes, keeping the current avatar visible until its replacement loads. */
  readonly update: (changes: PlushBotProps) => void

  /** Stop animation and release listeners, pending texture requests and WebGL resources. */
  readonly destroy: () => void

  constructor({ target, ...props }: PlushBotProps & MountOptions) {
    const player = createPlushPlayer(props, ASSET_URLS)
    const avatar = mount(target, props, player, createRenderer(player))

    this.svg = avatar.svg
    this.update = avatar.update
    this.destroy = avatar.destroy
  }

  /** Render an SVG placeholder or a preset with a public assetBase, without a DOM. */
  static renderToString(props: PlushBotProps = {}) {
    const player = createPlushPlayer(props, ASSET_URLS)

    return serialize(createRenderer(player).render(props, player.frame(), uniqueId('bloub-static')))
  }
}

export { PlushBot }
export type { PlushBotProps }
