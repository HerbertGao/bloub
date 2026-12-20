'use client'

import { createElement, useId, useImperativeHandle, useState } from 'react'
import type { CSSProperties, ReactElement, ReactNode, Ref } from 'react'
import { createPlayer, renderAvatar } from '@meowsora/bloub-core/runtime'
import type { AvatarProps, BloubBotRef, BotLayerContext } from '@meowsora/bloub-core/runtime'
import { usePlayer } from './runtime.js'

/** Appearance, playback controls and event handlers for the React avatar. */
interface BloubBotProps extends Omit<AvatarProps, 'cut'> {
  /** Replace the body, eyes, particles and badge. Orbit paths still surround this layer. */
  layer?: (context: BotLayerContext) => ReactNode
  /** Access the SVG element, `seek` and `renderAt` through a `BloubBotRef`. */
  ref?: Ref<BloubBotRef>
  /** CSS class names applied to the root SVG. */
  className?: string
  /** Inline styles applied to the root SVG. */
  style?: CSSProperties
}

/** Renders an animated SVG avatar with a flat body or a custom layer. */
function BloubBot(props: BloubBotProps): ReactElement {
  const [player] = useState(() => createPlayer(props))
  const { element, attach, frame } = usePlayer(props, player)
  const uid = useId()

  useImperativeHandle(
    props.ref,
    () => ({
      svg: element.current!,
      seek: player.seek,
      renderAt: player.renderAt,
    }),
    [player, element],
  )

  return renderAvatar<ReactNode, ReactElement>(
    createElement,
    props,
    player,
    frame,
    uid,
    {
      ref: attach,
      className: props.className,
      style: props.style,
    },
    props.layer,
  )
}

export { BloubBot }
export type { BloubBotProps, BloubBotRef, BotLayerContext }
