import { createPlayer, renderAvatar } from '@meowsora/bloub-core/runtime'
import type { AvatarProps, BloubBotRef, BotLayerContext } from '@meowsora/bloub-core/runtime'
import { attributes, mount } from '../runtime.js'
import type { Appearance, MountOptions } from '../runtime.js'
import { node, serialize, uniqueId } from '../svg.js'
import type { Child, SvgNode } from '../svg.js'

/** Appearance, playback and event handlers for the flat avatar. */
interface BloubBotProps extends Omit<AvatarProps, 'cut'>, Appearance {
  /** Draw into a persistent SVG group between the orbit paths in the browser. */
  layer?: (context: BotLayerContext, group: SVGGElement) => void
}

/** A flat SVG avatar with a playback clock and optional pointer tracking. */
class BloubBot implements BloubBotRef {
  /** The SVG appended to the target. */
  readonly svg: SVGSVGElement

  /** Merge changed properties without restarting the clock. */
  readonly update: (changes: BloubBotProps) => void

  /** Release subscriptions, event handlers and the mounted SVG. */
  readonly destroy: () => void

  /** Select a cycle block and an optional offset in seconds. */
  readonly seek: BloubBotRef['seek']

  /** Sample a cycle time in seconds without advancing playback. */
  readonly renderAt: BloubBotRef['renderAt']

  constructor({ target, ...props }: BloubBotProps & MountOptions) {
    const player = createPlayer(props)
    const avatar = mount(target, props, player, {
      render(next: BloubBotProps, frame, uid) {
        const { layer } = next

        return renderAvatar<Child, SvgNode>(
          node,
          next,
          player,
          frame,
          uid,
          attributes(next),
          layer
            ? (context) =>
                node('g', {
                  key: 'custom',
                  ref: (group: SVGGElement) => layer(context, group),
                })
            : undefined,
        )
      },
    })

    this.svg = avatar.svg
    this.update = avatar.update
    this.destroy = avatar.destroy
    this.seek = (index, offset) => {
      if (avatar.active()) {
        player.seek(index, offset)
      }
    }
    this.renderAt = (seconds) => {
      if (avatar.active()) {
        player.renderAt(seconds)
      }
    }
  }

  /** Return inline SVG without mounting a player or accessing the DOM. */
  static renderToString(props: Omit<BloubBotProps, 'layer'> = {}) {
    const player = createPlayer(props)

    return serialize(
      renderAvatar(node, props, player, player.frame(), uniqueId('bloub-static'), attributes(props)),
    )
  }
}

export { BloubBot }
export type { BloubBotProps, BloubBotRef, BotLayerContext }
