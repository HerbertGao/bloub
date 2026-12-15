import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
} from 'react'
import BloubBot, { type BotLayerContext } from './BloubBot.js'
import { BotEngine, type Look } from '../core/engine.js'
import {
  DEFAULT_EXPRESSION,
  EXPRESSION_BY_ID,
  type BotExpression,
  type ExpressionId,
} from '../core/expressions.js'
import { NOTIF_BLUE } from '../core/decor.js'
import { inkColor, SHAPE_BY_ID } from '../core/shapes.js'
import type { GazeScript } from '../core/gaze.js'
import { ASSET_URLS } from '../plush/assets.js'
import {
  BALL,
  GENERIC_PAD,
  PLUSH_CHARACTER_BY_ID,
  shapeBody,
  type PlushCharacterId,
  type PlushPad,
  type PlushShapeId,
  type PlushState,
} from '../plush/catalogue.js'
import PlushLayer from '../plush/layer.js'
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
  type DotsTrack,
  type PadFade,
} from '../plush/motion.js'
import { tinted } from '../plush/tint.js'
import { DEFAULT_TRANSITION, DURATION, transitionFrame, type PlushTransition } from '../plush/transition.js'

export interface PlushBotProps {
  /** Choose a preset with its own body, color and default expression. */
  character?: PlushCharacterId
  shape?: PlushShapeId
  /** Palette name or a six-digit hex value including #. */
  color?: string
  state?: PlushState
  expression?: ExpressionId | BotExpression
  /** Animate changes of shape, color or character. Defaults to flip. */
  transition?: PlushTransition
  /** Scale eye size and spacing together for small icons. */
  eyeScale?: number
  size?: number
  /** Maximum frame rate. Avatars with the same rate share a scheduler. */
  fps?: number
  /** Suspend the clock offscreen or in a hidden tab. Defaults to true. */
  autoPause?: boolean
  /** Pause at rest after transitions finish. Pointer tracking keeps the clock active. */
  paused?: boolean
  /** Sample a fixed time in seconds without starting a frame loop. */
  frozenAt?: number
  follow?: boolean
  /** Starting offset in seconds. Read only on mount. */
  initialPhase?: number
  /** Public URL prefix for WebP files, including the trailing slash. */
  assetBase?: string
  ariaLabel?: string
  className?: string
  style?: CSSProperties
}

interface BodySpec {
  key: string
  url: string | null
  shape: PlushShapeId
  pads: readonly [PlushPad, PlushPad]
  face: BotExpression | null
}

const genericPads = [GENERIC_PAD, GENERIC_PAD] as const
const neutral = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!

function view(body: BodySpec) {
  return { url: body.url, radii: SHAPE_BY_ID.get(body.shape)?.radii ?? [] }
}

function useTint(url: string, hex: string | null) {
  const [result, setResult] = useState<{ url: string; hex: string; image: string | null }>()
  useEffect(() => {
    if (!hex) return
    let current = true
    const finish = (image: string | null) => {
      if (current) setResult({ url, hex, image })
    }
    void tinted(url, hex).then(finish, () => finish(null))
    return () => {
      current = false
    }
  }, [url, hex])
  if (!hex) return url
  return result?.url === url && result.hex === hex ? result.image : undefined
}

function track(on: boolean): DotsTrack {
  return on ? { ...NO_DOTS, from: 1, on: true } : NO_DOTS
}

// Bundled assets resolve to file: URLs in Node. Use the same placeholder
// during server rendering and hydration, unless a public base was supplied.
const subscribeToClient = () => () => {}
const clientSnapshot = () => true
const serverSnapshot = () => false

export default function PlushBot(props: PlushBotProps) {
  const { state = 'idle', transition = DEFAULT_TRANSITION, assetBase, expression } = props
  const client = useSyncExternalStore(subscribeToClient, clientSnapshot, serverSnapshot)
  const assetsReady = client || Boolean(assetBase)
  const frozen = props.frozenAt !== undefined
  const character = props.character ? PLUSH_CHARACTER_BY_ID.get(props.character) : undefined
  const shape = character?.shape ?? props.shape ?? 'circle'
  const ink = character?.ink ?? inkColor(props.color)
  const href = useCallback(
    (file: string) => (assetBase ? `${assetBase}${file}` : (ASSET_URLS[file] ?? '')),
    [assetBase],
  )
  const source = href(character?.body ?? shapeBody(shape))
  const url = useTint(source, character ? null : ink)
  const dot = useTint(href(BALL), ink)
  const notif = useTint(href(BALL), NOTIF_BLUE)
  const requested = useMemo<BodySpec>(
    () => ({
      key: `${character ? '' : ink}|${source}`,
      url: url ?? null,
      shape,
      pads: character?.pads ?? genericPads,
      face: character?.face ?? null,
    }),
    [character, ink, shape, source, url],
  )

  const context = useRef<BotLayerContext | null>(null)
  const ready = useCallback((ctx: BotLayerContext) => {
    context.current = ctx
  }, [])
  const [change, setChange] = useState(() => ({
    before: requested,
    after: requested,
    startTime: -Infinity,
  }))
  const [switched, setSwitched] = useState(true)
  const body = switched ? change.after : change.before

  // Keep the old face until the visible side changes. While a transition is running
  // the latest request waits, superseding any intermediate colours or characters.
  useLayoutEffect(() => {
    if (url === undefined || (change.after.key === requested.key && change.after.url === url)) return
    const ctx = context.current
    if (!ctx || frozen || !change.after.url || transition === 'cut') {
      setChange({ before: requested, after: requested, startTime: -Infinity })
      setSwitched(true)
    } else if (change.startTime === -Infinity) {
      ctx.hold(DURATION[transition])
      setChange({ before: change.after, after: requested, startTime: ctx.clock() })
      setSwitched(transitionFrame(transition, 0).switched)
    }
  }, [url, requested, change, frozen, transition])
  const step = useCallback(({ switched, finished }: { switched: boolean; finished: boolean }) => {
    setSwitched(switched)
    if (finished)
      setChange((p) =>
        p.startTime === -Infinity ? p : { before: p.after, after: p.after, startTime: -Infinity },
      )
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

  useEffect(() => {
    if (typeof Image === 'undefined') return
    const images = new Set<HTMLImageElement>()
    for (const pad of body.pads) {
      for (const file of [pad.images.x, pad.images.y]) {
        const image = new Image()
        image.src = href(file)
        images.add(image)
      }
    }
    return () => images.clear()
  }, [body.pads, href])

  const previous = useRef(state)
  const lastLook = useRef<Look>(lookOf(state))
  const [gaze, setGaze] = useState<GazeScript>(() => () => lookOf(state))
  const [dots, setDots] = useState(() => track(state === 'thinking'))
  const [zs, setZs] = useState(() => track(state === 'asleep'))
  const [padFade, setPadFade] = useState<PadFade>(NO_PAD_FADE)
  useLayoutEffect(() => {
    const ctx = context.current
    if (!ctx) return
    const before = previous.current
    const t = ctx.clock()
    if (state !== before) {
      const script = enter(lastLook.current, state)
      setGaze(() => (time: number) => (lastLook.current = script(time)))
      if (!frozen && (before === 'failed') !== (state === 'failed')) {
        const from = before === 'failed' ? failedPads(body.pads, base) : body.pads
        setPadFade((fade) => padFadeToggle(fade, from, t))
      }
      setDots((current) => dotsToggle(current, state === 'thinking', t, state))
      setZs((current) => dotsToggle(current, state === 'asleep', t, state))
      previous.current = state
    }
    ctx.hold(Math.max(morphOf(state), state === 'failed' ? SHAKE : 0, EMERGE, BotEngine.SHAPE_MORPH))
  }, [state, frozen, body.pads, base, assetsReady])

  const visible = useMemo(
    () => ({
      before: view(change.before),
      after: view(change.after),
      startTime: change.startTime,
    }),
    [change],
  )

  return (
    <BloubBot
      size={props.size}
      shape={body.shape}
      color={ink}
      expression={face}
      state={engineState(state)}
      fps={props.fps}
      autoPause={props.autoPause}
      paused={props.paused}
      frozenAt={props.frozenAt}
      follow={
        props.follow && (state === 'idle' || state === 'wink' || state === 'wide' || state === 'notify')
      }
      gaze={gaze}
      initialPhase={props.initialPhase}
      ariaLabel={props.ariaLabel ?? 'Animated plush Bloub avatar'}
      className={props.className}
      style={props.style}
      layer={(ctx) =>
        assetsReady ? (
          <PlushLayer
            context={ctx}
            onReady={ready}
            change={visible}
            transition={transition}
            frozen={frozen}
            onStep={step}
            size={props.size}
            pads={pads}
            eyeScale={props.eyeScale}
            padFade={padFade}
            padHref={href}
            dot={dot ?? null}
            notif={notif ?? null}
            dots={dots}
            zs={zs}
          />
        ) : null
      }
    />
  )
}
