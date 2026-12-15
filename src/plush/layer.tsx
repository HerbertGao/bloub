import { Fragment, memo, useLayoutEffect } from 'react'
import type { RenderedEye } from '../bot/engine.js'
import type { BotLayerContext } from '../components/BloubBot.js'
import { RAYON } from '../bot/repere.js'
import PlushBody, { type PlushPassage } from './body.js'
import type { PlushPad } from './catalogue.js'
import { padExtent, padPieces, type PadPiece } from './slices.js'
import {
  dotsVisibility,
  faceGrowth,
  lidMask,
  matrixOf,
  restCapsule,
  unsquash,
  padFadeLevel,
  sleepZs,
  thinkingDots,
  type DotsTrack,
  type PadFade,
} from './motion.js'
import { REPOS_APRES, rendu, type PlushTransition, type Rendu } from './transition.js'
import { memeContenu } from '../egal.js'

/** la boule occupe 80 % de son image (`forme.py --boule`) */
const BOULE = 0.8
/** epaisseur du trait d'un « z », en fraction de son cote */
const Z_TRAIT = 0.24
const r1 = (v: number) => Math.round(v * 10) / 10
/** la couture d'un oeil ferme : fil sombre, creux et epaisseur en fraction de la largeur de l'oeil */
const COUTURE = '#1c1a1d'
const COUTURE_CREUX = 0.42
const COUTURE_TRAIT = 0.2
const PLUS = { mixBlendMode: 'plus-lighter' } as const
const ISOLE = { isolation: 'isolate' } as const

export interface PlushLayerProps {
  context: BotLayerContext
  onReady: (context: BotLayerContext) => void
  /** le corps, ou le passage d'un corps a l'autre ; une image nulle n'est pas encore prete */
  passage: PlushPassage
  transition: PlushTransition
  /** un bot fige n'a pas d'horloge qui avance : il montre le nouveau corps, au repos */
  frozen?: boolean
  /** l'etape de la transition, a chaque changement : le moteur suit `bascule` */
  onStep?: (step: Pick<Rendu, 'bascule' | 'fini'>) => void
  size?: number
  pads: readonly [PlushPad, PlushPad]
  /** l'echelle des yeux, dans le repere de l'oeil (cf. `eyeScale` de `PlushBot`) */
  eyeScale?: number
  /** les patins d'avant, en fondu sous les courants (entree et sortie de `failed`) */
  padFade?: PadFade
  padHref: (file: string) => string
  /** la boule teinte a la couleur du bot (points de reflexion) et au bleu de la pastille */
  dot: string | null
  notif: string | null
  dots: DotsTrack
  /** les « z » de `asleep` */
  zs: DotsTrack
}

/**
 * Le rendu peluche, branche dans `BloubBot` par `layer`. Le corps est une image FIXE :
 * il ne respire pas, ne se deforme pas. Seuls les yeux bougent, poses par les matrices
 * du moteur — c'est la peluche qui a ete validee, celle « qui ne bouge que des yeux ».
 * La seule exception est le changement de corps (`transition.ts`), qui emporte les yeux
 * avec lui.
 */

export default function PlushLayer(props: PlushLayerProps) {
  const { context, passage, transition, onStep, onReady, pads, padFade, eyeScale = 1 } = props
  const frame = context.frame()
  const t = context.time()
  const clock = context.clock()
  const step = props.frozen ? REPOS_APRES : rendu(transition, clock - passage.debut)
  const { sx, sy, bascule, fini } = step
  useLayoutEffect(() => {
    onReady(context)
  }, [context, onReady])
  useLayoutEffect(() => {
    onStep?.({ bascule, fini })
  }, [bascule, fini, onStep, passage.debut])

  const fade = padFade ? padFadeLevel(padFade, clock) : 1
  const sleep = dotsVisibility(props.zs, t)
  const recoil =
    eyeScale === 1
      ? null
      : faceGrowth(
          frame.eyes.map((eye, i) => {
            const pad = pads[i] ?? pads[0]
            const m = matrixOf(eye.matrix)
            m[4] = (m[4] ?? 0) + pad.dx * RAYON
            m[5] = (m[5] ?? 0) + pad.dy * RAYON
            return { m, w: eye.w, h: eye.h }
          }),
          eyeScale
        )
  const notif = frame.notif

  return (
    <g visibility={passage.apres.url === null ? 'hidden' : undefined}>
      <g opacity={frame.bodyAlpha} transform={sx === 1 && sy === 1 ? undefined : `scale(${sx},${sy})`}>
        <PlushBody
          passage={passage}
          transition={transition}
          rendu={step}
          clock={context.clock}
          size={props.size}
        />
        {frame.eyes.map((eye, i) => (
          <Eye
            key={i}
            id={`${context.uid}-paupiere-${i}`}
            eye={eye}
            pad={pads[i] ?? pads[0]}
            previous={padFade?.from?.[i] ?? padFade?.from?.[0]}
            fade={fade}
            sleep={sleep}
            href={props.padHref}
            scale={eyeScale}
            dx={recoil?.[i]?.x ?? 0}
            dy={recoil?.[i]?.y ?? 0}
          />
        ))}
      </g>
      {props.dot &&
        thinkingDots(props.dots, t).map((dot, i) => (
          <image
            key={i}
            href={props.dot!}
            x={(dot.x - dot.r / BOULE) * RAYON}
            y={(dot.y - dot.r / BOULE) * RAYON}
            width={((2 * dot.r) / BOULE) * RAYON}
            height={((2 * dot.r) / BOULE) * RAYON}
            opacity={dot.opacity}
          />
        ))}
      {sleepZs(props.zs, t).map((z, i) => {
        const h = (z.size * RAYON) / 2
        const cx = z.x * RAYON
        const cy = z.y * RAYON
        return (
          <path
            key={i}
            d={`M${r1(cx - h)},${r1(cy - h)}H${r1(cx + h)}L${r1(cx - h)},${r1(cy + h)}H${r1(cx + h)}`}
            fill="none"
            stroke={context.ink()}
            strokeWidth={r1(z.size * RAYON * Z_TRAIT)}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={z.opacity}
          />
        )
      })}
      {notif && props.notif && (
        <image
          href={props.notif}
          x={notif.x - notif.r / BOULE}
          y={notif.y - notif.r / BOULE}
          width={(2 * notif.r) / BOULE}
          height={(2 * notif.r) / BOULE}
        />
      )}
    </g>
  )
}

type EyeProps = {
  id: string
  eye: RenderedEye
  pad: PlushPad
  previous?: PlushPad
  fade: number
  sleep: number
  scale: number
  dx: number
  dy: number
  href: (file: string) => string
}

const Eye = memo(function Eye({ id, eye, pad, previous, fade, sleep, scale, dx, dy, href }: EyeProps) {
  const old = previous && previous.file !== pad.file && fade < 1 ? previous : null
  const m = matrixOf(eye.matrix)
  const { w, h } = restCapsule(m, eye.open, eye.rest, eye.w, eye.h)
  const pieces = padPieces(pad, w, h)
  const correction = unsquash(m, eye.open)
  const lid = lidMask(m, eye.open, eye.rest, { x: w / 2, y: h / 2 }, padExtent(pieces))
  const ox = pad.dx * RAYON + dx
  const oy = pad.dy * RAYON + dy
  const cx = ox + (lid?.x ?? 0)
  const cy = oy + (lid?.y ?? 0)
  const transform = `translate(${ox},${oy}) ${eye.matrix}${scale && scale !== 1 ? ` scale(${scale})` : ''}`

  // Add adjacent slices in an isolated group so antialiasing doesn't leave seams.
  function drawPad(p: PlushPad, slices: PadPiece[], opacity: number) {
    return (
      <g
        opacity={opacity < 1 ? opacity : undefined}
        transform={correction}
        style={slices.length > 1 ? ISOLE : undefined}
      >
        {slices.map((s, i) => (
          <svg
            key={i}
            x={s.x}
            y={s.y}
            width={s.w}
            height={s.h}
            viewBox={s.viewBox}
            preserveAspectRatio="none"
            style={slices.length > 1 ? PLUS : undefined}
          >
            <image href={href(p.images[s.src])} width="1" height="1" preserveAspectRatio="none" />
          </svg>
        ))}
      </g>
    )
  }

  return (
    <Fragment>
      {sleep < 1 && (
        <g mask={lid ? `url(#${id})` : undefined}>
          {lid && (
            <mask id={id}>
              <g transform={`translate(${cx},${cy}) scale(1,${lid.s}) translate(${-cx},${-cy})`}>
                <g transform={transform}>
                  <g transform={correction}>
                    {lid.bands.map((band, i) => (
                      <rect
                        key={i}
                        x={-band.w}
                        y={-band.h}
                        width={2 * band.w}
                        height={2 * band.h}
                        rx={band.r}
                        fill="#fff"
                        fillOpacity={band.alpha}
                      />
                    ))}
                  </g>
                </g>
              </g>
            </mask>
          )}
          <g transform={transform} opacity={eye.alpha}>
            {old && drawPad(old, padPieces(old, w, h), (1 - sleep) * (1 - fade))}
            {drawPad(pad, pieces, (1 - sleep) * (old ? fade : 1))}
          </g>
        </g>
      )}
      {sleep > 0 && (
        <g transform={transform} opacity={eye.alpha}>
          <path
            d={`M${r1(-eye.w / 2)},0Q0,${r1(eye.w * COUTURE_CREUX)} ${r1(eye.w / 2)},0`}
            fill="none"
            stroke={COUTURE}
            strokeWidth={r1(eye.w * COUTURE_TRAIT)}
            strokeLinecap="round"
            opacity={sleep}
          />
        </g>
      )}
    </Fragment>
  )
}, memeContenu)
