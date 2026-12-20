import type { MountOptions } from '@meowsora/bloub-core/internal/dom'
import { uniqueId } from '@meowsora/bloub-core/internal/dom'
import { createPlushDom } from '@meowsora/bloub-plush/internal/dom'
import type { PlushOptions } from '@meowsora/bloub-plush/internal/dom'
import { ASSET_URLS } from '#textures'

/** Texture, animation and root SVG options for the vanilla avatar. */
type PlushBotProps = PlushOptions

/** A textured SVG avatar that loads images and transitions between characters. */
class PlushBot {
  /** The SVG appended to the target. */
  readonly svg: SVGSVGElement

  /** Merge changes, keeping the current avatar visible until its replacement loads. */
  readonly update: (changes: PlushBotProps) => void

  /** Stop animation and release listeners, pending texture requests and WebGL resources. */
  readonly destroy: () => void

  constructor({ target, ...props }: PlushBotProps & MountOptions) {
    const avatar = createPlushDom(props, ASSET_URLS).mount({ target })

    this.svg = avatar.svg
    this.update = avatar.update
    this.destroy = avatar.destroy
  }

  /** Render an SVG placeholder or a preset with a public assetBase, without a DOM. */
  static renderToString(props: PlushBotProps = {}) {
    return createPlushDom(props, ASSET_URLS, uniqueId('bloub-static')).renderToString()
  }
}

export { PlushBot }
export type { PlushBotProps }
