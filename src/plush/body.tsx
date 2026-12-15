import { useId, useLayoutEffect, useRef, useState } from 'react'
import { HALF_VIEWBOX } from '../core/geometry.js'
import { warpRadii } from './transition.js'
import type { PlushTransition, TransitionFrame } from './transition.js'
import { VIEWBOX_SIZE, createWarp } from './warp.js'

interface PlushBodyView {
  url: string | null
  radii: readonly number[]
}

interface BodyChange {
  before: PlushBodyView
  after: PlushBodyView
  startTime: number
}

interface PlushBodyProps {
  change: BodyChange
  transition: PlushTransition
  frame: TransitionFrame
  clock: () => number
  size?: number
}

function image(url: string | null, mask?: string) {
  return (
    url && (
      <image
        href={url}
        x={-HALF_VIEWBOX}
        y={-HALF_VIEWBOX}
        width={VIEWBOX_SIZE}
        height={VIEWBOX_SIZE}
        mask={mask ? `url(#${mask})` : undefined}
      />
    )
  )
}

function PlushBody(props: PlushBodyProps) {
  const { change, transition, frame } = props

  if (frame.body === 'both') {
    if (transition === 'warp') {
      return <WarpCanvas key={change.startTime} {...props} />
    }

    if (transition === 'dissolve') {
      return <Dissolve change={change} blend={frame.blend} />
    }
  }

  return image(frame.body === 'before' ? change.before.url : change.after.url)
}

function WarpCanvas({ change, size, clock, frame }: PlushBodyProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const connected = useRef(false)
  const renderer = useRef<ReturnType<typeof createWarp>>(null)
  const [warp, setWarp] = useState<ReturnType<typeof createWarp>>(null)
  const side = Math.round((size ?? VIEWBOX_SIZE) * (globalThis.devicePixelRatio || 1))
  const { before, after, startTime } = change

  useLayoutEffect(() => {
    if (!before.url || !after.url) {
      return
    }

    const gl = (renderer.current ??= createWarp(canvas.current!))

    if (!gl) {
      return
    }

    connected.current = true

    let active = true

    void gl.loadBodies(before.url, after.url).then(
      () => {
        if (active) {
          setWarp(gl)
        }
      },
      () => {
        if (active) {
          setWarp(null)
        }
      },
    )

    return () => {
      active = false
      connected.current = false

      // Strict Mode immediately reconnects effects on the same canvas. Losing its
      // context is irreversible, so dispose only after the last cleanup.
      queueMicrotask(() => {
        if (!connected.current) {
          gl.dispose()
          renderer.current = null
        }
      })
    }
  }, [before.url, after.url])

  useLayoutEffect(() => {
    if (!warp) {
      return
    }

    const radii = warpRadii(before.radii, after.radii, clock() - startTime)
    warp.draw(before.radii, after.radii, radii, frame.blend)
  })

  return (
    <>
      <foreignObject
        x={-HALF_VIEWBOX}
        y={-HALF_VIEWBOX}
        width={VIEWBOX_SIZE}
        height={VIEWBOX_SIZE}
        style={{
          display: warp ? 'inline' : 'none',
        }}
      >
        <canvas
          ref={canvas}
          width={side}
          height={side}
          style={{
            width: '100%',
            height: '100%',
            display: 'block',
          }}
        />
      </foreignObject>
      {!warp && image(after.url)}
    </>
  )
}

const BAND = 0.12

// Use a fixed noise field and animate its threshold to reveal the new body.
function Dissolve(props: { change: BodyChange; blend: number }) {
  const uid = useId()

  function threshold(inverse: boolean) {
    const k = props.blend

    const slope = -1 / (0.4 * BAND)
    const origin = (k * (1 + BAND) + 0.75) / BAND

    return inverse ? { slope: -slope, origin: 1 - origin } : { slope, origin }
  }

  function filter(id: string, inverse: boolean) {
    return (
      <filter
        id={id}
        filterUnits="userSpaceOnUse"
        primitiveUnits="userSpaceOnUse"
        x={-HALF_VIEWBOX}
        y={-HALF_VIEWBOX}
        width={VIEWBOX_SIZE}
        height={VIEWBOX_SIZE}
        colorInterpolationFilters="sRGB"
      >
        <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves={4} seed={7} />
        <feColorMatrix type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1" />
        <feComponentTransfer>
          <feFuncR type="linear" slope={threshold(inverse).slope} intercept={threshold(inverse).origin} />
          <feFuncG type="linear" slope={threshold(inverse).slope} intercept={threshold(inverse).origin} />
          <feFuncB type="linear" slope={threshold(inverse).slope} intercept={threshold(inverse).origin} />
        </feComponentTransfer>
      </filter>
    )
  }

  function mask(id: string, filterId: string) {
    return (
      <mask
        id={id}
        maskUnits="userSpaceOnUse"
        x={-HALF_VIEWBOX}
        y={-HALF_VIEWBOX}
        width={VIEWBOX_SIZE}
        height={VIEWBOX_SIZE}
      >
        <rect
          x={-HALF_VIEWBOX}
          y={-HALF_VIEWBOX}
          width={VIEWBOX_SIZE}
          height={VIEWBOX_SIZE}
          filter={`url(#${filterId})`}
        />
      </mask>
    )
  }

  return (
    <>
      <defs>
        {filter(`${uid}-fa`, true)}
        {filter(`${uid}-fb`, false)}
        {mask(`${uid}-ma`, `${uid}-fa`)}
        {mask(`${uid}-mb`, `${uid}-fb`)}
      </defs>
      {image(props.change.before.url, `${uid}-ma`)}
      {image(props.change.after.url, `${uid}-mb`)}
    </>
  )
}

export { PlushBody }
export type { PlushBodyView, BodyChange, PlushBodyProps }
