import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactNode, Ref } from 'react'
import { NOTIF_BLUE } from '../core/decor.js'
import { BotEngine } from '../core/engine.js'
import type { BotFrame } from '../core/engine.js'
import { clamp, easings } from '../core/math.js'
import { lookTarget, TURN_TIME } from '../core/gaze.js'
import type { GazeScript } from '../core/gaze.js'
import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID } from '../core/expressions.js'
import type { BotExpression, ExpressionId } from '../core/expressions.js'
import { inkColor, DEFAULT_SHAPE, SHAPE_BY_ID, mixHex } from '../core/shapes.js'
import type { ShapeId } from '../core/shapes.js'
import { blockAt, defaultCycle, offsetOf } from '../core/cycles.js'
import type { Block } from '../core/cycles.js'
import { HALF_VIEWBOX, BODY_RADIUS } from '../core/geometry.js'
import { STATE_BY_ID } from '../core/states.js'
import type { StateId } from '../core/states.js'
import { equalContent } from '../utils/equal.js'
import { subscribeFrames } from '../utils/frameScheduler.js'
import { PIXEL_TOLERANCE, observeWidth, stabilizeEyes } from '../utils/subpixel.js'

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
interface BloubBotProps {
  /** Width and height of the SVG in CSS pixels. Defaults to 320. */
  size?: number
  /** Resting body shape for states that use the base body. Defaults to `circle`. */
  shape?: ShapeId
  /** Body color as a palette name or `#RRGGBB`. Defaults to `ink`. */
  color?: string
  /** Preset ID or custom face for `idle` and `swirl`. Defaults to `neutral`. */
  expression?: ExpressionId | BotExpression
  /** Color behind the eye cutouts and distant particles. Defaults to `#f9f9f9`. */
  paper?: string
  /** Accessible name for the SVG. Defaults to "Animated Bloub avatar". */
  ariaLabel?: string
  /**
   * Sample the current state at a fixed time in seconds and stop the animation loop.
   * To select a block by cycle time, use the ref's `renderAt` method.
   */
  frozenAt?: number
  /** Ordered playback blocks. Defaults to the blocks from `defaultCycle()`. */
  cycle?: Block[]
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
  /** Stop at rest after transitions settle. Pointer tracking keeps the clock active. */
  paused?: boolean
  /** Starting offset in seconds, read once on mount and ignored when `frozenAt` is set. */
  initialPhase?: number
  /** Render custom SVG content in place of the flat body, eyes, particles and badge. */
  layer?: (context: BotLayerContext) => ReactNode
  /** Receives the new block index when `seek` or automatic playback moves to a different block. */
  onBlockChange?: (value: number) => void
  /** Receives the block's state when a block is applied or `renderAt` enters a different block. */
  onStateChange?: (value: StateId) => void
  /** This callback is currently unused. Control playback with the `playing` prop. */
  onPlayingChange?: (value: boolean) => void
  /** Receives elapsed seconds within the block when it is applied and on each playback tick. */
  onElapsedChange?: (value: number) => void
  /** Access the SVG element, `seek` and `renderAt` through a `BloubBotRef`. */
  ref?: Ref<BloubBotRef>
  /** CSS class names applied to the root SVG. */
  className?: string
  /** Inline styles applied to the root SVG. */
  style?: CSSProperties
}

const defaultBlocks = defaultCycle().blocks

function settings(props: BloubBotProps) {
  const value = props.expression ?? DEFAULT_EXPRESSION

  return {
    ...props,
    cycle: props.cycle ?? defaultBlocks,
    radii: SHAPE_BY_ID.get(props.shape ?? DEFAULT_SHAPE)?.radii ?? null,
    face: typeof value === 'string' ? (EXPRESSION_BY_ID.get(value) ?? null) : value,
  }
}

// The engine and its clock live for the lifetime of this avatar. Changes from React
// are applied after commit so an interrupted render never mutates playback.
function createPlayer(initial: BloubBotProps) {
  let props = settings(initial)
  const phased = props.initialPhase !== undefined && props.frozenAt === undefined
  const phase = phased ? props.initialPhase! : 0
  const start = blockAt(props.cycle, phase)
  let index = props.block ?? start.index
  let elapsed = props.elapsed ?? start.elapsed

  const firstState =
    props.state ??
    (phased || props.playing || props.block !== undefined ? props.cycle[index]?.state : undefined) ??
    'idle'

  const engine = new BotEngine(BODY_RADIUS, firstState, props.radii, props.face)

  if (phased) {
    engine.reset(firstState, phase - start.elapsed)
  }

  let frameAt = props.frozenAt ?? phase
  let currentFrame = engine.sample(frameAt)
  const subscribers = new Set<() => void>()

  function subscribe(notify: () => void) {
    subscribers.add(notify)

    return () => {
      subscribers.delete(notify)
    }
  }

  let unitsPerPixel = 0

  function draw(seconds: number, live = false) {
    frameAt = seconds

    const next = engine.sample(seconds)

    if (live) {
      next.eyes = stabilizeEyes(currentFrame.eyes, next.eyes, unitsPerPixel * PIXEL_TOLERANCE)
    }

    currentFrame = next

    for (const notify of subscribers) {
      notify()
    }
  }

  let svg: SVGSVGElement | null = null
  let unsubscribe: (() => void) | undefined
  let last = 0
  let clock = phase
  let blockStart = clock - elapsed
  let nextAt = Infinity
  let lastRenderedBlock = -1
  let onscreen = true
  let stirring = true
  let heldUntil = -Infinity

  function sync() {
    const live =
      svg &&
      props.frozenAt === undefined &&
      (!props.paused || props.follow || stirring) &&
      (props.autoPause === false || (onscreen && document.visibilityState !== 'hidden'))

    if (live && !unsubscribe && typeof requestAnimationFrame !== 'undefined') {
      last = 0
      unsubscribe = subscribeFrames(props.fps, tick)
    } else if (!live) {
      halt()
    }
  }

  function halt() {
    unsubscribe?.()
    unsubscribe = undefined
  }

  function hold(seconds: number) {
    heldUntil = Math.max(heldUntil, clock + seconds)
    stirring = true
    sync()
  }

  function apply(i: number, from = 0, posePhase = 0) {
    const block = props.cycle[i]

    if (!block) {
      nextAt = Infinity

      return
    }

    index = i
    elapsed = from
    blockStart = clock - from
    props.onElapsedChange?.(from)
    props.onStateChange?.(block.state)
    engine.setState(block.state, clock, posePhase)
    nextAt = props.playing ? blockStart + block.duration : Infinity
    hold(0)
  }

  function seek(i: number, offset = 0) {
    if (index !== i) {
      props.onBlockChange?.(i)
    }

    apply(i, offset)
  }

  // Reset when the block index moves backward so the previous pose cannot bleed into the new frame.
  function renderAt(seconds: number) {
    const blocks = props.cycle

    if (!blocks.length) {
      return
    }

    const { index } = blockAt(blocks, seconds)

    if (index !== lastRenderedBlock) {
      const current = blocks[index]!
      props.onStateChange?.(current.state)

      if (index < lastRenderedBlock) {
        engine.reset(current.state, offsetOf(blocks, index))
      } else {
        engine.setState(current.state, offsetOf(blocks, index))
      }

      lastRenderedBlock = index
    }

    draw(seconds)
  }

  let pointer: { x: number; y: number } | null = null
  let aiming = false
  let turnSince = 0
  let gazeSince = 0
  let scripted = false
  const SCRIPT_MORPH = 1 / 60

  function onPointerMove(event: PointerEvent) {
    if (event.pointerType === 'touch') {
      return
    }

    pointer = { x: event.clientX, y: event.clientY }
  }

  function onPointerLeave() {
    pointer = null
  }

  function release() {
    if (!aiming) {
      return
    }

    engine.setLook(null, clock, TURN_TIME)
    hold(TURN_TIME)
    aiming = false
  }

  function aim() {
    if (!STATE_BY_ID.get(engine.state)?.baseFace) {
      release()

      return
    }

    const box = svg?.getBoundingClientRect()

    if (!box || box.width === 0 || box.height === 0) {
      return
    }

    if (!aiming) {
      turnSince = clock
    }

    const halfWidth = Math.max(1, window.innerWidth / 2)
    const halfHeight = Math.max(1, window.innerHeight / 2)

    engine.setLook(
      lookTarget({
        nx: pointer ? clamp((pointer.x - (box.left + box.width / 2)) / halfWidth, -1, 1) : 0,
        ny: pointer ? clamp((pointer.y - (box.top + box.height / 2)) / halfHeight, -1, 1) : 0,
        turnProgress: easings.easeOutQuint(clamp((clock - turnSince) / TURN_TIME)),
        pointer: pointer !== null,
      }),
      clock,
    )

    aiming = true
  }

  function scriptedGaze(run: GazeScript) {
    engine.setLook(run(clock - gazeSince), clock, SCRIPT_MORPH)
  }

  function detach() {
    window.removeEventListener('pointermove', onPointerMove)
    document.removeEventListener('pointerleave', onPointerLeave)
  }

  // Allow time spent waiting for the next capped frame, but clamp long stalls.
  function tick(ms: number) {
    const budget = props.fps && props.fps > 0 ? 1 / props.fps : 0

    const dt = last ? Math.min((ms - last) / 1000, 0.064 + budget) : 0
    last = ms
    clock += dt

    if (props.playing) {
      if (clock >= nextAt && props.cycle.length) {
        seek((index + 1) % props.cycle.length)
      } else {
        elapsed = clock - blockStart
        props.onElapsedChange?.(elapsed)
      }
    }

    if (props.follow) {
      aim()
    } else if (props.gaze) {
      scriptedGaze(props.gaze)
    }

    draw(clock, true)

    if (props.paused && !props.follow && clock >= heldUntil && engine.quiet(clock)) {
      stirring = false
      sync()
    }
  }

  function follow() {
    if (props.follow && props.frozenAt === undefined) {
      window.addEventListener('pointermove', onPointerMove)
      document.addEventListener('pointerleave', onPointerLeave)
    } else {
      detach()
      release()
    }
  }

  function updateGaze() {
    if (props.gaze) {
      gazeSince = clock
      scripted = true
      engine.setLook(props.gaze(0), clock - SCRIPT_MORPH, SCRIPT_MORPH)
      hold(SCRIPT_MORPH)
    } else if (scripted) {
      engine.setLook(null, clock)
      hold(BotEngine.LOOK_MORPH)
      scripted = false
    }
  }

  function update(next: BloubBotProps) {
    const previous = props
    props = settings(next)

    if (props.fps !== previous.fps) {
      halt()
    }

    if (props.gaze !== previous.gaze) {
      updateGaze()
    }

    if (props.follow !== previous.follow || props.frozenAt !== previous.frozenAt) {
      follow()
    }

    // A seek can be echoed back through controlled props. Keep its fractional offset.
    const moved = props.block !== undefined && props.block !== index && props.block !== previous.block
    const blocks = props.cycle
    const changedCycle = !equalContent(blocks, previous.cycle)

    if (moved) {
      apply(props.block!)
    }

    if (props.state !== previous.state && props.state && engine.state !== props.state && !moved) {
      engine.setState(props.state, clock)
      hold(0)
    }

    if (props.playing !== previous.playing) {
      if (!props.playing) {
        nextAt = Infinity
      } else if (!moved) {
        apply(index, props.elapsed ?? elapsed)
      }
    }

    if (changedCycle) {
      if (!blocks.length) {
        nextAt = Infinity
      } else if (index >= blocks.length) {
        seek(blocks.length - 1)
      } else if (blocks[index]!.state !== engine.state) {
        const offset = phase % blocks[index]!.duration
        apply(index, offset, offset)
      } else {
        nextAt = props.playing ? blockStart + blocks[index]!.duration : Infinity
      }
    }

    if (props.radii !== previous.radii) {
      engine.setShape(props.radii, clock)
      hold(0)
    }

    const changedFace = !equalContent(props.face, previous.face)

    if (changedFace) {
      engine.setExpression(props.face, clock)
      hold(0)
    }

    if (props.paused && !previous.paused) {
      hold(0)
    }

    if (
      props.frozenAt !== undefined &&
      (props.frozenAt !== previous.frozenAt ||
        props.state !== previous.state ||
        changedFace ||
        props.radii !== previous.radii ||
        moved ||
        changedCycle)
    ) {
      draw(props.frozenAt)
    }

    sync()
  }

  function mount(element: SVGSVGElement) {
    svg = element
    follow()
    updateGaze()

    if (props.frozenAt === undefined && (props.cycle !== defaultBlocks || props.playing || !props.state)) {
      apply(index, elapsed)
    }

    sync()

    return () => {
      svg = null
      halt()
      detach()
    }
  }

  function observe(element: SVGSVGElement) {
    onscreen = true
    sync()
    document.addEventListener('visibilitychange', sync)

    const observer =
      typeof IntersectionObserver === 'undefined'
        ? null
        : new IntersectionObserver((entries) => {
            const latest = entries.at(-1)

            if (latest) {
              onscreen = latest.isIntersecting
            }

            sync()
          })

    observer?.observe(element)

    const size = observeWidth(element, (width) => {
      unitsPerPixel = width > 0 ? (HALF_VIEWBOX * 2) / width : 0
    })

    return () => {
      document.removeEventListener('visibilitychange', sync)
      observer?.disconnect()
      size?.disconnect()
    }
  }

  return {
    mount,
    observe,
    update,
    seek,
    renderAt,
    subscribe,
    frame: () => currentFrame,

    clock: () => clock,

    time: () => frameAt,
    hold,
  }
}

/**
 * Renders an animated SVG avatar with a flat body or a custom layer.
 * Use `state` for one animation or pass `cycle` and `playing` for a repeating sequence.
 *
 * @example
 * ```tsx
 * import { BloubBot } from '@meowsora/bloub'
 *
 * <BloubBot shape="ghost" expression="curious" color="purple" size={96} />
 * ```
 */
function BloubBot(props: BloubBotProps) {
  const [player] = useState(() => createPlayer(props))
  const svg = useRef<SVGSVGElement>(null)

  useLayoutEffect(() => player.update(props), [player, props])

  useLayoutEffect(() => player.mount(svg.current!), [player])

  const frozen = props.frozenAt !== undefined

  useLayoutEffect(() => {
    if (!frozen) {
      return player.observe(svg.current!)
    }
  }, [player, frozen])

  useImperativeHandle(
    props.ref,
    () => ({
      svg: svg.current!,
      seek: player.seek,
      renderAt: player.renderAt,
    }),
    [player],
  )

  const uid = useId()
  const maskId = `bot-mask-${uid}`
  const frame = useSyncExternalStore(player.subscribe, player.frame, player.frame)
  const { size = 320, color, paper = '#f9f9f9' } = props
  const ink = inkColor(color)
  const { notch, notif, arcs } = frame

  const dots = (
    <g>
      {frame.dots.map((dot, i) => {
        const fill = dot.color ?? (dot.depth === undefined ? ink : mixHex(paper, ink, dot.depth))

        return dot.d ? (
          <path
            key={i}
            fill={fill}
            opacity={dot.opacity}
            d={dot.d}
            transform={`translate(${dot.x} ${dot.y}) rotate(${dot.rot ?? 0}) scale(${BODY_RADIUS})`}
          />
        ) : (
          <circle key={i} fill={fill} opacity={dot.opacity} cx={dot.x} cy={dot.y} r={dot.r} />
        )
      })}
    </g>
  )

  function currents(side: 'back' | 'front') {
    return (
      <g fill="none" strokeLinecap="round">
        {arcs.map((arc) => (
          <path
            key={arc.id}
            d={arc[side]}
            stroke={`url(#${uid}-${arc.id})`}
            strokeWidth={arc.width}
            opacity={arc.opacity}
          />
        ))}
      </g>
    )
  }

  return (
    <svg
      ref={svg}
      width={size}
      height={size}
      viewBox={`${-HALF_VIEWBOX} ${-HALF_VIEWBOX} ${HALF_VIEWBOX * 2} ${HALF_VIEWBOX * 2}`}
      role="img"
      aria-label={props.ariaLabel ?? 'Animated Bloub avatar'}
      className={props.className}
      style={props.style}
    >
      <defs>
        {!props.layer && (
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x={-HALF_VIEWBOX}
            y={-HALF_VIEWBOX}
            width={HALF_VIEWBOX * 2}
            height={HALF_VIEWBOX * 2}
          >
            <path d={frame.bodyPath} fill="#fff" />
            {frame.eyes.map((eye, i) => (
              <path key={i} d={eye.d} transform={eye.matrix} opacity={eye.alpha} fill="#000" />
            ))}
            {notch && <circle cx={notch.x} cy={notch.y} r={notch.r} fill="#000" />}
          </mask>
        )}
        {arcs.map((arc) => (
          <linearGradient
            key={arc.id}
            id={`${uid}-${arc.id}`}
            gradientUnits="userSpaceOnUse"
            x1={arc.grad.x1}
            y1={arc.grad.y1}
            x2={arc.grad.x2}
            y2={arc.grad.y2}
          >
            {arc.grad.stops.map((stop, i) => (
              <stop key={i} offset={i / (arc.grad.stops.length - 1)} stopColor={stop} />
            ))}
          </linearGradient>
        ))}
      </defs>
      {currents('back')}
      {props.layer ? (
        props.layer({
          uid,
          frame: () => frame,
          time: player.time,
          clock: player.clock,
          hold: player.hold,
          ink: () => ink,
        })
      ) : (
        <>
          {frame.dotsBehind && dots}
          <g opacity={frame.bodyAlpha}>
            <path d={frame.bodyPath} fill={paper} />
            <g mask={`url(#${maskId})`}>
              <rect
                x={-HALF_VIEWBOX}
                y={-HALF_VIEWBOX}
                width={HALF_VIEWBOX * 2}
                height={HALF_VIEWBOX * 2}
                fill={ink}
              />
            </g>
          </g>
          {!frame.dotsBehind && dots}
          {notif && <circle cx={notif.x} cy={notif.y} r={notif.r} fill={NOTIF_BLUE} />}
        </>
      )}
      {currents('front')}
    </svg>
  )
}

export { BloubBot }
export type { BloubBotRef, BotLayerContext, BloubBotProps }
