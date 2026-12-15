import { useId, useImperativeHandle, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { CSSProperties, ReactNode, Ref } from 'react'
import { NOTIF_BLUE } from '../bot/decor.js'
import { BotEngine, type BotFrame } from '../bot/engine.js'
import { clamp, easings } from '../bot/math.js'
import { lookTarget, TURN_TIME, type GazeScript } from '../ui/gaze.js'
import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID, type BotExpression } from '../bot/expressions.js'
import { COLOR_BY_ID, DEFAULT_COLOR, DEFAULT_SHAPE, SHAPE_BY_ID, mixHex } from '../bot/skins.js'
import { blockAt, defaultCycle, offsetOf, type Block } from '../bot/cycles.js'
import { DEMI_VIEWBOX, RAYON } from '../bot/repere.js'
import { STATE_BY_ID, type StateId } from '../bot/states.js'
import { memeContenu } from '../egal.js'
import { abonnerCadence } from './cadence.js'
import { FRACTION_DE_PIXEL, mesurerPixels, yeuxStables } from './sous-pixel.js'

export interface BloubBotRef {
  readonly svg: SVGSVGElement
  seek(index: number, offset?: number): void
  renderAt(seconds: number): void
}

/**
 * Ce que le composant passe a un rendu de remplacement du corps (`layer`).
 *
 * `frame` est l'image courante du moteur ; `time` l'instant ou elle a ete echantillonnee,
 * et `clock` l'horloge du bot MAINTENANT — c'est sur elle que le composant date ses
 * changements d'etat (`engine.setState(id, clock)`), donc un rendu qui date les siens
 * pareil reste dans le meme temps que le moteur, fige ou pas.
 *
 * `hold` est la seule chose qu'un rendu dit au composant : « j'ai une transition qui court
 * encore tant de secondes ». Un bot en pause (`paused`) ne s'arrete pas avant ; sans elle,
 * il s'arreterait des que le moteur est au repos et figerait la transition du rendu.
 */
export interface BotLayerContext {
  frame: () => BotFrame
  time: () => number
  clock: () => number
  hold: (seconds: number) => void
  ink: () => string
  uid: string
}

export interface BloubBotProps {
  size?: number
  shape?: string
  /** un id du personnalisateur, ou une couleur `#rrggbb` donnee telle quelle */
  color?: string
  /** un id du catalogue, ou une expression complete (un visage qui n'est pas au catalogue) */
  expression?: string | BotExpression
  paper?: string
  ariaLabel?: string
  frozenAt?: number
  cycle?: Block[]
  follow?: boolean
  gaze?: GazeScript | null
  block?: number
  state?: StateId
  playing?: boolean
  elapsed?: number
  /**
   * Cadence maximale de rendu, en images par seconde. Sans elle le bot dessine a
   * la cadence de l'ecran : sur un 120 Hz c'est deux fois le travail d'un 60 Hz
   * pour la meme animation. Le rendu tombe sur le plus grand diviseur de la
   * cadence de l'ecran qui ne depasse pas `fps`, donc l'intervalle reste
   * regulier — un bot bride a 30 sur un ecran a 75 Hz dessine a 25.
   */
  fps?: number
  /**
   * Suspend la boucle quand personne ne peut voir le bot : onglet en arriere-plan,
   * element sorti du viewport, ancetre `display: none`. L'horloge s'arrete avec
   * elle, donc l'animation reprend sur la pose qu'elle avait — elle ne saute pas.
   * A mettre a `false` seulement si le SVG est lu hors ecran par autre chose que
   * `renderAt` (l'export, lui, passe par `frozenAt` et n'a jamais de boucle).
   */
  autoPause?: boolean
  /**
   * Arrete le bot sans le figer : l'horloge s'arrete sur la pose a l'ecran, et la reprise
   * repart de la meme, donc rien ne saute ni a l'arret ni au depart. L'arret attend que le
   * bot soit au repos — pas de fondu, de morph ou de clignement en cours, pas de transition
   * du `layer` — et un changement de prop pendant la pause se joue jusqu'au bout avant de
   * s'arreter a nouveau. C'est ce qu'il faut a un avatar qui ne bouge qu'au survol :
   * `frozenAt`, lui, dessine une DATE, et passer de l'un a l'autre ferait sauter la pose.
   * Un bot qui suit le pointeur (`follow`) ne s'arrete pas.
   */
  paused?: boolean
  /**
   * Date de depart du bot dans son montage, en secondes. Lue une fois, au montage :
   * l'horloge, le bloc et la pose partent de cette date, donc plusieurs bots montes
   * ensemble ne respirent pas a l'unisson. Ignoree par un bot fige (`frozenAt`).
   */
  initialPhase?: number
  /**
   * Rendu de remplacement du corps, des points et de la pastille : le moteur tourne
   * pareil, seul le dessin change. C'est ce que `@norbert_bodziony/bloub/plush` branche
   * ici ; le code du rendu reste dans son entree, hors du bundle principal.
   */
  layer?: (context: BotLayerContext) => ReactNode
  onBlockChange?: (value: number) => void
  onStateChange?: (value: StateId) => void
  onPlayingChange?: (value: boolean) => void
  onElapsedChange?: (value: number) => void
  ref?: Ref<BloubBotRef>
  className?: string
  class?: string
  style?: CSSProperties | string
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
  const engine = new BotEngine(RAYON, firstState, props.radii, props.face)
  if (phased) engine.reset(firstState, phase - start.elapsed)

  let frameAt = props.frozenAt ?? phase
  let currentFrame = engine.sample(frameAt)
  const subscribers = new Set<() => void>()
  function subscribe(notify: () => void) {
    subscribers.add(notify)
    return () => {
      subscribers.delete(notify)
    }
  }

  let unitesParPixel = 0
  function draw(seconds: number, live = false) {
    frameAt = seconds
    const next = engine.sample(seconds)
    if (live) next.eyes = yeuxStables(currentFrame.eyes, next.eyes, unitesParPixel * FRACTION_DE_PIXEL)
    currentFrame = next
    for (const notify of subscribers) notify()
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
      unsubscribe = abonnerCadence(props.fps, tick)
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
    if (index !== i) props.onBlockChange?.(i)
    apply(i, offset)
  }

  function renderAt(seconds: number) {
    const blocks = props.cycle
    if (!blocks.length) return
    const { index } = blockAt(blocks, seconds)
    if (index !== lastRenderedBlock) {
      const current = blocks[index]!
      props.onStateChange?.(current.state)
      if (index < lastRenderedBlock) engine.reset(current.state, offsetOf(blocks, index))
      else engine.setState(current.state, offsetOf(blocks, index))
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
    if (event.pointerType === 'touch') return
    pointer = { x: event.clientX, y: event.clientY }
  }

  function onPointerLeave() {
    pointer = null
  }

  function release() {
    if (!aiming) return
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
    if (!box || box.width === 0 || box.height === 0) return
    if (!aiming) turnSince = clock
    const halfWidth = Math.max(1, window.innerWidth / 2)
    const halfHeight = Math.max(1, window.innerHeight / 2)
    engine.setLook(
      lookTarget({
        nx: pointer ? clamp((pointer.x - (box.left + box.width / 2)) / halfWidth, -1, 1) : 0,
        ny: pointer ? clamp((pointer.y - (box.top + box.height / 2)) / halfHeight, -1, 1) : 0,
        tour: easings.easeOutQuint(clamp((clock - turnSince) / TURN_TIME)),
        pointer: pointer !== null,
      }),
      clock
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

  /*
   * La bride `fps` et le sommeil entre deux images vivent dans `cadence.ts`, communs a tous
   * les bots de la meme bride : `tick` n'est appele que pour une image a dessiner.
   */
  function tick(ms: number) {
    const budget = props.fps && props.fps > 0 ? 1 / props.fps : 0
    // un sommeil sous la bride dure jusqu'a `budget` : il ne compte pas comme une longue absence
    const dt = last ? Math.min((ms - last) / 1000, 0.064 + budget) : 0
    last = ms
    clock += dt

    if (props.playing) {
      if (clock >= nextAt && props.cycle.length) seek((index + 1) % props.cycle.length)
      else {
        elapsed = clock - blockStart
        props.onElapsedChange?.(elapsed)
      }
    }

    if (props.follow) aim()
    else if (props.gaze) scriptedGaze(props.gaze)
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
    if (props.fps !== previous.fps) halt()
    if (props.gaze !== previous.gaze) updateGaze()
    if (props.follow !== previous.follow || props.frozenAt !== previous.frozenAt) follow()

    // A seek can be echoed back through controlled props. Keep its fractional offset.
    const moved = props.block !== undefined && props.block !== index && props.block !== previous.block
    const blocks = props.cycle
    const changedCycle = !memeContenu(blocks, previous.cycle)
    if (moved) apply(props.block!)
    if (props.state !== previous.state && props.state && engine.state !== props.state && !moved) {
      engine.setState(props.state, clock)
      hold(0)
    }
    if (props.playing !== previous.playing) {
      if (!props.playing) nextAt = Infinity
      else if (!moved) apply(index, props.elapsed ?? elapsed)
    }
    if (changedCycle) {
      if (!blocks.length) nextAt = Infinity
      else if (index >= blocks.length) seek(blocks.length - 1)
      else if (blocks[index]!.state !== engine.state) {
        const offset = phase % blocks[index]!.duration
        apply(index, offset, offset)
      } else nextAt = props.playing ? blockStart + blocks[index]!.duration : Infinity
    }
    if (props.radii !== previous.radii) {
      engine.setShape(props.radii, clock)
      hold(0)
    }
    const changedFace = !memeContenu(props.face, previous.face)
    if (changedFace) {
      engine.setExpression(props.face, clock)
      hold(0)
    }
    if (props.paused && !previous.paused) hold(0)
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
            if (latest) onscreen = latest.isIntersecting
            sync()
          })
    observer?.observe(element)
    const size = mesurerPixels(element, (width) => {
      unitesParPixel = width > 0 ? (DEMI_VIEWBOX * 2) / width : 0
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

export default function BloubBot(props: BloubBotProps) {
  const [player] = useState(() => createPlayer(props))
  const svg = useRef<SVGSVGElement>(null)
  useLayoutEffect(() => player.update(props), [player, props])
  useLayoutEffect(() => player.mount(svg.current!), [player])
  const frozen = props.frozenAt !== undefined
  useLayoutEffect(() => {
    if (!frozen) return player.observe(svg.current!)
  }, [player, frozen])
  useImperativeHandle(
    props.ref,
    () => ({
      svg: svg.current!,
      seek: player.seek,
      renderAt: player.renderAt,
    }),
    [player]
  )

  const style = props.style
  useLayoutEffect(() => {
    if (typeof style !== 'string') return
    const element = svg.current!
    element.style.cssText = style
    return () => {
      element.style.cssText = ''
    }
  }, [style])

  const uid = useId()
  const maskId = `bot-mask-${uid}`
  const frame = useSyncExternalStore(player.subscribe, player.frame, player.frame)
  const { size = 320, color = DEFAULT_COLOR, paper = '#f9f9f9' } = props
  const ink = COLOR_BY_ID.get(color)?.hex ?? (/^#[0-9a-f]{6}$/i.test(color) ? color : '#0a0a0c')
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
            transform={`translate(${dot.x} ${dot.y}) rotate(${dot.rot ?? 0}) scale(${RAYON})`}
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
      viewBox={`${-DEMI_VIEWBOX} ${-DEMI_VIEWBOX} ${DEMI_VIEWBOX * 2} ${DEMI_VIEWBOX * 2}`}
      role="img"
      aria-label={props.ariaLabel ?? 'Animated Bloub avatar'}
      className={props.className ?? props.class}
      style={typeof style === 'string' ? undefined : style}
    >
      <defs>
        {!props.layer && (
          <mask
            id={maskId}
            maskUnits="userSpaceOnUse"
            x={-DEMI_VIEWBOX}
            y={-DEMI_VIEWBOX}
            width={DEMI_VIEWBOX * 2}
            height={DEMI_VIEWBOX * 2}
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
                x={-DEMI_VIEWBOX}
                y={-DEMI_VIEWBOX}
                width={DEMI_VIEWBOX * 2}
                height={DEMI_VIEWBOX * 2}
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
