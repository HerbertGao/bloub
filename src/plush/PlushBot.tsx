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
import BloubBot, { type BotLayerContext } from '../components/BloubBot.js'
import { BotEngine, type Look } from '../bot/engine.js'
import {
  DEFAULT_EXPRESSION,
  EXPRESSION_BY_ID,
  type BotExpression,
  type ExpressionId,
} from '../bot/expressions.js'
import { NOTIF_BLUE } from '../bot/decor.js'
import { COLOR_BY_ID, SHAPE_BY_ID } from '../bot/skins.js'
import type { GazeScript } from '../ui/gaze.js'
import { ASSET_URLS } from './assets.js'
import {
  BALL,
  GENERIC_PAD,
  PLUSH_CHARACTER_BY_ID,
  shapeBody,
  type PlushCharacterId,
  type PlushPad,
  type PlushShapeId,
  type PlushState,
} from './catalogue.js'
import PlushLayer from './layer.js'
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
} from './motion.js'
import { tinted } from './tint.js'
import { DEFAULT_TRANSITION, DUREE, rendu, type PlushTransition } from './transition.js'

export interface PlushBotProps {
  /** un des six personnages : corps, couleur, yeux et visage cuits. Prioritaire sur `shape`. */
  character?: PlushCharacterId
  /** une forme grise, teinte en `color` */
  shape?: PlushShapeId
  /** un id du personnaliseur ou `#rrggbb` ; ignore pour un personnage */
  color?: string
  /**
   * `asleep` et `failed` imposent leur visage (yeux fermes ; la pose et l'inclinaison de
   * `triste` sur l'oeil le plus ouvert de la peluche, cf. `failedFace`), comme `wink` et
   * `wide` le leur : `expression` n'y compte pas.
   */
  state?: PlushState
  /**
   * Le visage au repos : un id du catalogue ou une expression complete. Sans lui, un
   * personnage garde le sien et une forme prend `neutre`. Il glisse vers le nouveau
   * visage avec la duree des morphs du moteur.
   */
  expression?: ExpressionId | BotExpression
  /**
   * Comment le corps change (forme, personnage ou couleur) : `flip` par defaut, `pop`,
   * `warp`, `dissolve` ou `cut`. Les yeux suivent le corps. Cf. `transition.ts`.
   */
  transition?: PlushTransition
  /**
   * Agrandit le visage : un avatar de 24 a 40 px lit mieux son regard avec des yeux plus
   * grands que ceux de la capture, comme un caractere en petit corps a une graisse a lui.
   * Les yeux ET leur ecart grandissent, depuis le bord exterieur du visage (`faceGrowth`) :
   * agrandis sur place, ils passaient a travers le bord des formes etroites. CHOISI, 1 par
   * defaut (le visage ajuste, rendu identique) ; le moteur ne change pas. `wide` deborde deja
   * des corps courts a 1, et davantage au-dela.
   */
  eyeScale?: number
  size?: number
  fps?: number
  autoPause?: boolean
  /**
   * Arrete la peluche sur la pose a l'ecran, apres la transition en cours, et la reprend de
   * la meme pose : rien ne saute. Pour un avatar qui ne bouge qu'au survol, c'est elle, pas
   * `frozenAt` (cf. `paused` de `BloubBot`).
   */
  paused?: boolean
  frozenAt?: number
  follow?: boolean
  initialPhase?: number
  /**
   * Ou trouver les images si le bundler ne les a pas emises avec le paquet (un CDN, un
   * dossier `public/`). Un prefixe d'URL : `${assetBase}${fichier}`.
   */
  assetBase?: string
  ariaLabel?: string
  className?: string
  class?: string
  style?: CSSProperties | string
}

interface Corps {
  key: string
  url: string | null
  shape: string
  pads: readonly [PlushPad, PlushPad]
  face: BotExpression | null
}

const genericPads = [GENERIC_PAD, GENERIC_PAD] as const
const neutral = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!

function view(body: Corps) {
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
  const shape = character?.shape ?? props.shape ?? 'cercle'
  const color = props.color ?? 'encre'
  const ink =
    character?.ink ?? COLOR_BY_ID.get(color)?.hex ?? (/^#[0-9a-f]{6}$/i.test(color) ? color : '#0a0a0c')
  const href = useCallback(
    (file: string) => (assetBase ? `${assetBase}${file}` : (ASSET_URLS[file] ?? '')),
    [assetBase]
  )
  const source = href(character?.body ?? shapeBody(props.shape ?? 'cercle'))
  const url = useTint(source, character ? null : ink)
  const dot = useTint(href(BALL), ink)
  const notif = useTint(href(BALL), NOTIF_BLUE)
  const requested = useMemo<Corps>(
    () => ({
      key: `${character ? '' : ink}|${source}`,
      url: url ?? null,
      shape,
      pads: character?.pads ?? genericPads,
      face: character?.face ?? null,
    }),
    [character, ink, shape, source, url]
  )

  const context = useRef<BotLayerContext | null>(null)
  const ready = useCallback((ctx: BotLayerContext) => {
    context.current = ctx
  }, [])
  const [passage, setPassage] = useState(() => ({ avant: requested, apres: requested, debut: -Infinity }))
  const [switched, setSwitched] = useState(true)
  const body = switched ? passage.apres : passage.avant

  // Keep the old face until the visible side changes. While a transition is running
  // the latest request waits, superseding any intermediate colours or characters.
  useLayoutEffect(() => {
    if (url === undefined || (passage.apres.key === requested.key && passage.apres.url === url)) return
    const ctx = context.current
    if (!ctx || frozen || !passage.apres.url || transition === 'cut') {
      setPassage({ avant: requested, apres: requested, debut: -Infinity })
      setSwitched(true)
    } else if (passage.debut === -Infinity) {
      ctx.hold(DUREE[transition])
      setPassage({ avant: passage.apres, apres: requested, debut: ctx.clock() })
      setSwitched(rendu(transition, 0).bascule)
    }
  }, [url, requested, passage, frozen, transition])
  const step = useCallback(({ bascule, fini }: { bascule: boolean; fini: boolean }) => {
    setSwitched(bascule)
    if (fini)
      setPassage((p) => (p.debut === -Infinity ? p : { avant: p.apres, apres: p.apres, debut: -Infinity }))
  }, [])

  const base = body.face ?? neutral
  const face = useMemo(
    () =>
      faceOf(state, base) ??
      (typeof expression === 'string' ? (EXPRESSION_BY_ID.get(expression) ?? neutral) : (expression ?? base)),
    [state, base, expression]
  )
  const pads = useMemo(
    () => (state === 'failed' ? failedPads(body.pads, base) : body.pads),
    [state, body.pads, base]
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
      avant: view(passage.avant),
      apres: view(passage.apres),
      debut: passage.debut,
    }),
    [passage]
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
      className={props.className ?? props.class}
      style={props.style}
      layer={(ctx) =>
        assetsReady ? (
          <PlushLayer
            context={ctx}
            onReady={ready}
            passage={visible}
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
