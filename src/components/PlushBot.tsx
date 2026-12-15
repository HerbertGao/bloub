import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { CSSProperties } from 'react'
import { Avatar } from './BloubBot.js'
import type { BotLayerContext } from './BloubBot.js'
import { BotEngine } from '../core/engine.js'
import type { Look } from '../core/engine.js'
import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID } from '../core/expressions.js'
import type { BotExpression, ExpressionId } from '../core/expressions.js'
import { NOTIF_BLUE } from '../core/decor.js'
import { inkColor, SHAPE_BY_ID } from '../core/shapes.js'
import type { GazeScript } from '../core/gaze.js'
import { ASSET_URLS } from '../plush/assets.js'
import { BALL, GENERIC_PAD, PLUSH_CHARACTER_BY_ID, shapeBody } from '../plush/catalogue.js'
import type { PlushCharacterId, PlushPad, PlushShapeId, PlushState } from '../plush/catalogue.js'
import { PlushLayer } from '../plush/layer.js'
import {
  EMERGE,
  NO_DOTS,
  NO_PAD_FADE,
  SHAKE,
  dotsToggle,
  engineState,
  enter,
  faceOf,
  failedPads,
  lookOf,
  morphOf,
  padFadeToggle,
} from '../plush/motion.js'
import type { DotsTrack, PadFade } from '../plush/motion.js'
import { tinted } from '../plush/tint.js'
import { DEFAULT_TRANSITION, DURATION, transitionFrame } from '../plush/transition.js'
import type { PlushTransition } from '../plush/transition.js'

/** Appearance, texture loading and playback controls for `PlushBot`. */
interface PlushBotProps {
  /** Preset that overrides `shape` and `color` and supplies the default face. */
  character?: PlushCharacterId
  /** Body shape when no character is selected. Defaults to `circle`. */
  shape?: PlushShapeId
  /** Tint for a custom shape as a palette name or `#RRGGBB`. Defaults to `ink`. */
  color?: string
  /** Plush animation to display. Defaults to `idle`. */
  state?: PlushState
  /** Preset ID or custom face for `idle` and `thinking`. Other states supply their own expressions. */
  expression?: ExpressionId | BotExpression
  /** How to switch characters, shapes or colors. Defaults to `flip`. Use `cut` to skip the animation. */
  transition?: PlushTransition
  /** Multiplier for eye size and spacing. Defaults to 1. Set to 0 to hide the eyes. */
  eyeScale?: number
  /** Width and height of the SVG in CSS pixels. Defaults to 320. */
  size?: number
  /** Maximum frames per second. Omit or pass zero to use the browser's refresh rate. */
  fps?: number
  /** Suspend playback offscreen or in a hidden tab. Defaults to `true`. */
  autoPause?: boolean
  /** Stop at rest after transitions settle. Active pointer tracking keeps the clock running. */
  paused?: boolean
  /** Sample at a fixed time in seconds. Body changes skip their transition while frozen. */
  frozenAt?: number
  /** Follow a non-touch pointer while `idle`. Other states keep their own gaze. */
  follow?: boolean
  /** Starting offset in seconds, read once on mount and ignored when `frozenAt` is set. */
  initialPhase?: number
  /**
   * Public URL prefix for the WebP files. Include the trailing slash, as in `/images/`.
   * This lets the server render preset character images. Custom colors still require browser tinting.
   */
  assetBase?: string
  /** Accessible name for the SVG. Defaults to "Animated plush Bloub avatar". */
  ariaLabel?: string
  /** CSS class names applied to the root SVG. */
  className?: string
  /** Inline styles applied to the root SVG. */
  style?: CSSProperties
}

interface BodySpec {
  key: string
  ink: string
  href: (file: string) => string
  url: string | null
  shape: PlushShapeId
  pads: readonly [PlushPad, PlushPad]
  face: BotExpression | null
}

const genericPads = [GENERIC_PAD, GENERIC_PAD] as const
const neutral = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!

function view(body: BodySpec) {
  return {
    url: body.url,
    radii: SHAPE_BY_ID.get(body.shape)?.radii ?? [],
  }
}

function useTint(url: string, hex: string | null) {
  const [result, setResult] = useState<{
    url: string
    hex: string
    image: string | null
  }>()

  useEffect(() => {
    if (!hex) {
      return
    }

    let current = true

    const finish = (image: string | null) => {
      if (current) {
        setResult({
          url,
          hex,
          image,
        })
      }
    }

    void tinted(url, hex).then(finish, () => finish(null))

    return () => {
      current = false
    }
  }, [url, hex])

  // Keep the last decoration available while it fades out.
  if (!hex) {
    return result?.image
  }

  return result?.url === url && result.hex === hex ? result.image : undefined
}

function track(on: boolean): DotsTrack {
  return on
    ? {
        ...NO_DOTS,
        from: 1,
        on: true,
      }
    : NO_DOTS
}

// Bundled assets resolve to file: URLs in Node. Use the same placeholder
// during server rendering and hydration, unless a public base was supplied.
function subscribeToClient() {
  return () => {}
}

function clientSnapshot() {
  return true
}

function serverSnapshot() {
  return false
}

/**
 * Renders a textured avatar using a character preset or a custom shape and color.
 * Without `assetBase`, built-in images appear after the component mounts in the browser.
 *
 * @example
 * ```tsx
 * import { PlushBot } from '@meowsora/bloub/plush'
 *
 * <PlushBot character="nexo" state="thinking" size={96} />
 * ```
 */
function PlushBot(props: PlushBotProps) {
  const { state = 'idle', transition = DEFAULT_TRANSITION, assetBase, expression } = props
  const client = useSyncExternalStore(subscribeToClient, clientSnapshot, serverSnapshot)
  const assetsReady = client || Boolean(assetBase)
  const frozen = props.frozenAt !== undefined
  const character = props.character ? PLUSH_CHARACTER_BY_ID.get(props.character) : undefined
  const shape = character?.shape ?? props.shape ?? 'circle'
  const ink = character?.ink ?? inkColor(props.color).toLowerCase()

  const href = useCallback(
    (file: string) => (assetBase ? `${assetBase}${file}` : (ASSET_URLS[file] ?? '')),
    [assetBase],
  )

  const source = href(character?.body ?? shapeBody(shape))
  const image = useTint(source, character ? null : ink)
  const url = character ? source : image

  const requested = useMemo<BodySpec>(
    () => ({
      key: `${ink}|${source}`,
      ink,
      href,
      url: url ?? null,
      shape,
      pads: character?.pads ?? genericPads,
      face: character?.face ?? null,
    }),
    [character, ink, href, shape, source, url],
  )

  const context = useRef<BotLayerContext | null>(null)

  const ready = useCallback((ctx: BotLayerContext) => {
    context.current = ctx
  }, [])

  const [change, setChange] = useState(() => ({
    before: requested,
    after: requested,
    transition,
    startTime: -Infinity,
  }))

  const [switched, setSwitched] = useState(true)
  const body = switched ? change.after : change.before
  const padHref = body.href
  const [failed, setFailed] = useState<BodySpec>()
  const fallback = failed === change.after || (url === null && !change.after.url)
  const dot = useTint(body.href(BALL), !fallback && state === 'thinking' ? body.ink : null)
  const notif = useTint(body.href(BALL), !fallback && state === 'notify' ? NOTIF_BLUE : null)

  // Keep the old face until the visible side changes. While a transition is running
  // the latest request waits, superseding any intermediate colors or characters.
  useLayoutEffect(() => {
    if (!url || (change.after.key === requested.key && change.after.url === url)) {
      return
    }

    const ctx = context.current

    if (!ctx || frozen || fallback || !change.after.url || transition === 'cut') {
      setChange({
        before: requested,
        after: requested,
        transition,
        startTime: -Infinity,
      })

      setSwitched(true)
    } else if (change.startTime === -Infinity) {
      ctx.hold(DURATION[transition])

      setChange({
        before: change.after,
        after: requested,
        transition,
        startTime: ctx.clock(),
      })

      setSwitched(transitionFrame(transition, 0).switched)
    }
  }, [url, requested, change, frozen, fallback, transition])

  const step = useCallback(({ switched, finished }: { switched: boolean; finished: boolean }) => {
    setSwitched(switched)

    if (finished) {
      setChange((p) =>
        p.startTime === -Infinity
          ? p
          : {
              ...p,
              before: p.after,
              startTime: -Infinity,
            },
      )
    }
  }, [])

  const base = body.face ?? neutral

  const face = useMemo(
    () =>
      faceOf(state, base) ??
      (typeof expression === 'string'
        ? (EXPRESSION_BY_ID.get(expression) ?? neutral)
        : (expression ?? base)),
    [state, base, expression],
  )

  const pads = useMemo(
    () => (state === 'failed' ? failedPads(body.pads, base) : body.pads),
    [state, body.pads, base],
  )

  const preloadEyes = Boolean(body.url) && !fallback && state !== 'asleep' && props.eyeScale !== 0

  useEffect(() => {
    if (!preloadEyes || typeof Image === 'undefined') {
      return
    }

    const files = new Set(body.pads.flatMap(({ images }) => [images.x, images.y]))
    const images = Array.from(files, (file) => {
      const image = new Image()
      image.src = padHref(file)

      return image
    })

    return () => {
      images.length = 0
    }
  }, [body.pads, padHref, preloadEyes])

  const previous = useRef(state)
  const lastLook = useRef<Look>(lookOf(state))
  const [gaze, setGaze] = useState<GazeScript>(() => () => lookOf(state))
  const frozenGaze = useCallback(() => lookOf(state), [state])
  const [dots, setDots] = useState(() => track(state === 'thinking'))
  const [zs, setZs] = useState(() => track(state === 'asleep'))
  const [padFade, setPadFade] = useState<PadFade>(NO_PAD_FADE)

  useLayoutEffect(() => {
    const ctx = context.current

    if (!ctx || previous.current === state) {
      return
    }

    const before = previous.current
    const t = ctx.clock()

    const script = frozen ? frozenGaze : enter(lastLook.current, state)
    setGaze(() => (time: number) => (lastLook.current = script(time)))

    if (frozen) {
      // Resume from the selected face without replaying an old entrance.
      lastLook.current = lookOf(state)
      setPadFade(NO_PAD_FADE)
    } else if ((before === 'failed') !== (state === 'failed')) {
      const from = before === 'failed' ? failedPads(body.pads, base) : body.pads
      setPadFade((fade) => padFadeToggle(fade, from, t))
    }

    function toggle(current: DotsTrack, on: boolean) {
      return frozen ? track(on) : dotsToggle(current, on, t, state)
    }

    setDots((current) => toggle(current, state === 'thinking'))
    setZs((current) => toggle(current, state === 'asleep'))
    previous.current = state
    ctx.hold(Math.max(morphOf(state), state === 'failed' ? SHAKE : 0, EMERGE, BotEngine.SHAPE_MORPH))
  }, [state, frozen, frozenGaze, body.pads, base, assetsReady])

  const visible = useMemo(
    () => ({
      before: view(change.before),
      after: view(change.after),
      startTime: change.startTime,
    }),
    [change],
  )

  function renderLayer(ctx: BotLayerContext) {
    if (!assetsReady) {
      return null
    }

    // A server-rendered image may have failed before hydration attached the error listener.
    return (
      <PlushLayer
        key={client && body.url ? body.key : undefined}
        onImageError={() => setFailed(body)}
        context={ctx}
        onReady={ready}
        change={visible}
        transition={change.transition}
        frozen={frozen}
        onStep={step}
        size={props.size}
        pads={pads}
        eyeScale={props.eyeScale}
        padFade={frozen ? NO_PAD_FADE : padFade}
        padHref={padHref}
        dot={dot ?? null}
        notif={notif ?? null}
        dots={frozen ? track(state === 'thinking') : dots}
        zs={frozen ? track(state === 'asleep') : zs}
      />
    )
  }

  return (
    <Avatar
      cut={change.transition === 'cut' ? body.key : undefined}
      hideEyes={props.eyeScale === 0}
      size={props.size}
      shape={fallback ? shape : body.shape}
      color={fallback ? ink : body.ink}
      expression={face}
      state={fallback && state === 'thinking' ? state : engineState(state)}
      fps={props.fps}
      autoPause={props.autoPause}
      paused={props.paused}
      frozenAt={props.frozenAt}
      follow={props.follow && state === 'idle'}
      gaze={frozen ? frozenGaze : gaze}
      initialPhase={props.initialPhase}
      ariaLabel={props.ariaLabel ?? 'Animated plush Bloub avatar'}
      className={props.className}
      style={props.style}
      layer={fallback ? undefined : renderLayer}
    />
  )
}

export { PlushBot }
export type { PlushBotProps }
