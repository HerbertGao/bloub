import type { BotFrame } from '../engine/engine.js'
import type { GazeScript } from '../engine/gaze.js'
import type { BotExpression, ExpressionId } from '../engine/expressions.js'
import type { ShapeId } from '../engine/shapes.js'
import type { Block } from '../engine/cycles.js'
import type { StateId } from '../engine/states.js'

/** Common playback lifecycle used by both flat and textured avatars. */
interface Player<Props, Frame> {
  frame(): Frame
  subscribe(notify: () => void): () => void
  update(props: Props): void
  mount(element: SVGSVGElement): () => void
  observe(element: SVGSVGElement): () => void
}

/** Imperative controls available through the `BloubBot` ref. */
interface BloubBotRef {
  /** The mounted root SVG element. */
  readonly svg: SVGSVGElement

  /**
   * Select a cycle block for playback. Use `renderAt` to draw a frame while frozen.
   *
   * @param index - Zero-based block index.
   * @param offset - Elapsed seconds within the block. Defaults to zero.
   */
  seek(index: number, offset?: number): void

  /** Draw a frame at the given cycle time in seconds without advancing the playback clock. */
  renderAt(seconds: number): void
}

/** Frame data and timing controls for a custom SVG layer. */
interface BotLayerContext {
  /** Read the frame for the current render. */
  frame: () => BotFrame
  /** Read the sampled time in seconds, including a frozen or manually rendered time. */
  time: () => number
  /** Read the live playback clock in seconds. Manual renders do not advance it. */
  clock: () => number
  /** Delay pausing by this many seconds of playback time so a layer can finish its transition. */
  hold: (seconds: number) => void
  /** Read the resolved body color as a six-digit hex string. */
  ink: () => string
  /** Instance ID for namespacing SVG masks, gradients and filters. */
  uid: string
}

/** Appearance, playback controls and event handlers for `BloubBot`. */
interface AvatarProps {
  /** Width and height of the SVG in CSS pixels. Defaults to 320. */
  size?: number
  /** Resting body shape for states that use the base body. Defaults to `circle`. */
  shape?: ShapeId
  /** Body color as a palette name or `#RRGGBB`. Defaults to `ink`. */
  color?: string
  /** Preset ID or custom face for `idle` and `swirl`. Defaults to `neutral`. */
  expression?: ExpressionId | BotExpression
  /** CSS color behind the eye cutouts and distant particles. Defaults to `#f9f9f9`. */
  paper?: string
  /** Accessible name for the SVG. Defaults to "Animated Bloub avatar". */
  ariaLabel?: string
  /**
   * Sample the current state at a fixed time in seconds and stop the animation loop.
   * To select a block by cycle time, use the ref's `renderAt` method.
   */
  frozenAt?: number
  /** Ordered playback blocks. Defaults to `defaultCycle().blocks`. An empty cycle uses `state` or `idle`. */
  cycle?: readonly Block[]
  /** Track a non-touch pointer in `idle` and `swirl`. Enabling this takes priority over `gaze`. */
  follow?: boolean
  /** Compute a look from seconds since the script started. Pass `null` to clear it. */
  gaze?: GazeScript | null
  /** Zero-based cycle index. Changing it selects the new block from its start. */
  block?: number
  /** Animation to display independently of a cycle. Defaults to `idle` when used on its own. */
  state?: StateId
  /** Advance through the cycle on repeat. Defaults to `false`, which still animates the current state. */
  playing?: boolean
  /** Seconds into the block on mount or when playback resumes. Changing this alone does not seek. */
  elapsed?: number
  /** Maximum frames per second. Omit or pass zero to use the browser's refresh rate. */
  fps?: number
  /** Suspend playback offscreen or in a hidden tab. Defaults to `true`. */
  autoPause?: boolean
  /** Pause the cycle and stop drawing once transitions settle. Pointer tracking stays active. */
  paused?: boolean
  /** Starting offset in seconds, read once on mount and ignored when `frozenAt` is set. */
  initialPhase?: number
  /** Receives the new block index when `seek` or automatic playback moves to a different block. */
  onBlockChange?: (value: number) => void
  /** Receives the block's state when a block is applied or `renderAt` enters a different block. */
  onStateChange?: (value: StateId) => void
  /** Receives elapsed seconds within the block when it is applied and on each playback tick. */
  onElapsedChange?: (value: number) => void
  /** Switch the face immediately when a texture changes. */
  cut?: string
}

export type { Player, AvatarProps, BloubBotRef, BotLayerContext }
