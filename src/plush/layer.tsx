import { Fragment, memo, useLayoutEffect } from 'react'
import type { RenderedEye } from '../core/engine.js'
import type { BotLayerContext } from '../components/BloubBot.js'
import { BODY_RADIUS } from '../core/geometry.js'
import { PlushBody } from './body.js'
import type { BodyChange } from './body.js'
import type { PlushPad } from './catalogue.js'
import { padExtent, padPieces } from './slices.js'
import type { PadPiece } from './slices.js'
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
} from './motion.js'
import type { DotsTrack, PadFade } from './motion.js'
import { FINAL_FRAME, transitionFrame } from './transition.js'
import type { PlushTransition, TransitionFrame } from './transition.js'
import { equalContent } from '../utils/equal.js'

interface PlushLayerProps {
  context: BotLayerContext
  onReady: (context: BotLayerContext) => void
  change: BodyChange
  transition: PlushTransition
  frozen?: boolean
  onStep?: (step: Pick<TransitionFrame, 'switched' | 'finished'>) => void
  size?: number
  pads: readonly [PlushPad, PlushPad]
  eyeScale?: number
  padFade?: PadFade
  padHref: (file: string) => string
  dot: string | null
  notif: string | null
  dots: DotsTrack
  zs: DotsTrack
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

const BALL_SIZE = 0.8

const Z_STROKE = 0.24

function r1(v: number) {
  return Math.round(v * 10) / 10
}

const SEAM = '#1c1a1d'
const SEAM_SHADOW = 0.42
const SEAM_STROKE = 0.2

const PLUS = {
  mixBlendMode: 'plus-lighter',
} as const

const ISOLATE = {
  isolation: 'isolate',
} as const

// Only body transitions move the texture. Eyes, badges and dots follow the sampled frame.
function PlushLayer(props: PlushLayerProps) {
  const { context, change, transition, onStep, onReady, pads, padFade, eyeScale = 1 } = props
  const frame = context.frame()
  const t = context.time()
  const clock = context.clock()
  const step = props.frozen ? FINAL_FRAME : transitionFrame(transition, clock - change.startTime)
  const { sx, sy, switched, finished } = step

  useLayoutEffect(() => {
    onReady(context)
  }, [context, onReady])

  useLayoutEffect(() => {
    onStep?.({ switched, finished })
  }, [switched, finished, onStep, change.startTime])

  const fade = padFade ? padFadeLevel(padFade, clock) : 1
  const sleep = dotsVisibility(props.zs, t)

  const recoil =
    eyeScale === 1
      ? null
      : faceGrowth(
          frame.eyes.map((eye, i) => {
            const pad = pads[i] ?? pads[0]
            const m = matrixOf(eye.matrix)
            m[4] = (m[4] ?? 0) + pad.dx * BODY_RADIUS
            m[5] = (m[5] ?? 0) + pad.dy * BODY_RADIUS

            return { m, w: eye.w, h: eye.h }
          }),
          eyeScale,
        )

  const notif = frame.notif

  return (
    <g visibility={change.after.url === null ? 'hidden' : undefined}>
      <g opacity={frame.bodyAlpha} transform={sx === 1 && sy === 1 ? undefined : `scale(${sx},${sy})`}>
        <PlushBody
          change={change}
          transition={transition}
          frame={step}
          clock={context.clock}
          size={props.size}
        />
        {frame.eyes.map((eye, i) => (
          <Eye
            key={i}
            id={`${context.uid}-eyelid-${i}`}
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
            x={(dot.x - dot.r / BALL_SIZE) * BODY_RADIUS}
            y={(dot.y - dot.r / BALL_SIZE) * BODY_RADIUS}
            width={((2 * dot.r) / BALL_SIZE) * BODY_RADIUS}
            height={((2 * dot.r) / BALL_SIZE) * BODY_RADIUS}
            opacity={dot.opacity}
          />
        ))}
      {sleepZs(props.zs, t).map((z, i) => {
        const h = (z.size * BODY_RADIUS) / 2
        const cx = z.x * BODY_RADIUS
        const cy = z.y * BODY_RADIUS

        return (
          <path
            key={i}
            d={`M${r1(cx - h)},${r1(cy - h)}H${r1(cx + h)}L${r1(cx - h)},${r1(cy + h)}H${r1(cx + h)}`}
            fill="none"
            stroke={context.ink()}
            strokeWidth={r1(z.size * BODY_RADIUS * Z_STROKE)}
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity={z.opacity}
          />
        )
      })}
      {notif && props.notif && (
        <image
          href={props.notif}
          x={notif.x - notif.r / BALL_SIZE}
          y={notif.y - notif.r / BALL_SIZE}
          width={(2 * notif.r) / BALL_SIZE}
          height={(2 * notif.r) / BALL_SIZE}
        />
      )}
    </g>
  )
}

const Eye = memo(function Eye({ id, eye, pad, previous, fade, sleep, scale, dx, dy, href }: EyeProps) {
  const old = previous && previous.file !== pad.file && fade < 1 ? previous : null
  const m = matrixOf(eye.matrix)
  const { w, h } = restCapsule(m, eye.open, eye.rest, eye.w, eye.h)
  const pieces = padPieces(pad, w, h)
  const correction = unsquash(m, eye.open)
  const lid = lidMask(m, eye.open, eye.rest, { x: w / 2, y: h / 2 }, padExtent(pieces))
  const ox = pad.dx * BODY_RADIUS + dx
  const oy = pad.dy * BODY_RADIUS + dy
  const cx = ox + (lid?.x ?? 0)
  const cy = oy + (lid?.y ?? 0)
  const transform = `translate(${ox},${oy}) ${eye.matrix}${scale && scale !== 1 ? ` scale(${scale})` : ''}`

  function drawPad(p: PlushPad, slices: PadPiece[], opacity: number) {
    return (
      <g
        opacity={opacity < 1 ? opacity : undefined}
        transform={correction}
        style={slices.length > 1 ? ISOLATE : undefined}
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
            d={`M${r1(-eye.w / 2)},0Q0,${r1(eye.w * SEAM_SHADOW)} ${r1(eye.w / 2)},0`}
            fill="none"
            stroke={SEAM}
            strokeWidth={r1(eye.w * SEAM_STROKE)}
            strokeLinecap="round"
            opacity={sleep}
          />
        </g>
      )}
    </Fragment>
  )
}, equalContent)

export { PlushLayer }
export type { PlushLayerProps }
