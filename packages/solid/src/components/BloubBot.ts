import { createUniqueId, untrack } from 'solid-js'
import { createFlatDom } from '@meowsora/bloub-core/internal/dom'
import type { FlatOptions } from '@meowsora/bloub-core/internal/dom'
import type { BloubBotRef, BotLayerContext } from '@meowsora/bloub-core/runtime'
import { renderSvg } from './runtime.js'

/** Appearance and playback options for a Solid flat avatar. */
interface BloubBotProps extends Omit<FlatOptions, 'className'> {
  /** CSS classes on the root SVG. */
  class?: string
  /** Receives the SVG and playback controls after mounting. */
  ref?: (avatar: BloubBotRef) => void
}

/** Render a reactive flat avatar with Solid 2. */
function BloubBot(props: BloubBotProps) {
  function options(): FlatOptions {
    return { ...props, className: props.class }
  }

  const avatar = createFlatDom(untrack(options), 'solid-' + createUniqueId())

  return renderSvg(avatar, options, (svg) => {
    props.ref?.({ svg, seek: avatar.seek, renderAt: avatar.renderAt })
  })
}

export { BloubBot }
export type { BloubBotProps, BloubBotRef, BotLayerContext }
