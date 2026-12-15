import { useId, useLayoutEffect, useRef, useState } from 'react'
import { DEMI_VIEWBOX } from '../bot/repere.js'
import { rayonsWarp, type PlushTransition, type Rendu } from './transition.js'
import { COTE_VIEWBOX, creeWarp } from './warp.js'

/** un corps de passage : l'image (deja teinte) et le contour que le moteur lui donne */
export interface PlushBodyView {
  url: string | null
  radii: readonly number[]
}

/** un changement de corps, date sur l'horloge du bot */
export interface PlushPassage {
  avant: PlushBodyView
  apres: PlushBodyView
  debut: number
}

export interface PlushBodyProps {
  passage: PlushPassage
  transition: PlushTransition
  rendu: Rendu
  /** l'instant du bot, pour les rayons du `warp` */
  clock: () => number
  /** cote du bot en px, pour la resolution du canvas du `warp` */
  size?: number
}

function image(url: string | null, masque?: string) {
  return (
    url && (
      <image
        href={url}
        x={-DEMI_VIEWBOX}
        y={-DEMI_VIEWBOX}
        width={COTE_VIEWBOX}
        height={COTE_VIEWBOX}
        mask={masque ? `url(#${masque})` : undefined}
      />
    )
  )
}

export default function PlushBody(props: PlushBodyProps) {
  const { passage, transition, rendu } = props
  if (rendu.corps === 'deux') {
    if (transition === 'warp') return <WarpCanvas key={passage.debut} {...props} />
    if (transition === 'dissolve') return <Dissolve passage={passage} melange={rendu.melange} />
  }
  return image(rendu.corps === 'avant' ? passage.avant.url : passage.apres.url)
}

function WarpCanvas({ passage, size, clock, rendu }: PlushBodyProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const renderer = useRef<ReturnType<typeof creeWarp>>(null)
  const [warp, setWarp] = useState<ReturnType<typeof creeWarp>>(null)
  const cote = Math.round((size ?? COTE_VIEWBOX) * (globalThis.devicePixelRatio || 1))
  const { avant, apres, debut } = passage
  useLayoutEffect(() => {
    if (!avant.url || !apres.url) return
    const gl = (renderer.current ??= creeWarp(canvas.current!))
    if (!gl) return
    let active = true
    void gl.corps(avant.url, apres.url).then(
      () => {
        if (active) setWarp(gl)
      },
      () => {
        if (active) setWarp(null)
      }
    )
    return () => {
      active = false
      // Strict Mode immediately reconnects effects on the same canvas. Losing its
      // context is irreversible, so dispose only after the last cleanup.
      queueMicrotask(() => {
        if (renderer.current === gl && !canvas.current) {
          gl.detruit()
          renderer.current = null
        }
      })
    }
  }, [avant.url, apres.url])

  useLayoutEffect(() => {
    if (!warp) return
    const radii = rayonsWarp(avant.radii, apres.radii, clock() - debut)
    warp.dessine(avant.radii, apres.radii, radii, rendu.melange)
  })

  return (
    <>
      <foreignObject
        x={-DEMI_VIEWBOX}
        y={-DEMI_VIEWBOX}
        width={COTE_VIEWBOX}
        height={COTE_VIEWBOX}
        style={{ display: warp ? 'inline' : 'none' }}
      >
        <canvas
          ref={canvas}
          width={cote}
          height={cote}
          style={{ width: '100%', height: '100%', display: 'block' }}
        />
      </foreignObject>
      {!warp && image(apres.url)}
    </>
  )
}

/* --- dissolve : un bruit fixe, seuille par le melange --- */
// bande douce du seuil, en fraction du bruit normalise
const BANDE = 0.12

function Dissolve(props: { passage: PlushPassage; melange: number }) {
  const uid = useId()
  const seuil = (inverse: boolean) => {
    const k = props.melange
    // bruit fractal ~ [0.3, 0.7] ramene a [0, 1] : m = n / 0.4 - 0.75
    const pente = -1 / (0.4 * BANDE)
    const origine = (k * (1 + BANDE) + 0.75) / BANDE
    return inverse ? { pente: -pente, origine: 1 - origine } : { pente, origine }
  }
  const filtre = (id: string, inverse: boolean) => (
    <filter
      id={id}
      filterUnits="userSpaceOnUse"
      primitiveUnits="userSpaceOnUse"
      x={-DEMI_VIEWBOX}
      y={-DEMI_VIEWBOX}
      width={COTE_VIEWBOX}
      height={COTE_VIEWBOX}
      colorInterpolationFilters="sRGB"
    >
      <feTurbulence type="fractalNoise" baseFrequency="0.05" numOctaves={4} seed={7} />
      <feColorMatrix type="matrix" values="1 0 0 0 0  1 0 0 0 0  1 0 0 0 0  0 0 0 0 1" />
      <feComponentTransfer>
        <feFuncR type="linear" slope={seuil(inverse).pente} intercept={seuil(inverse).origine} />
        <feFuncG type="linear" slope={seuil(inverse).pente} intercept={seuil(inverse).origine} />
        <feFuncB type="linear" slope={seuil(inverse).pente} intercept={seuil(inverse).origine} />
      </feComponentTransfer>
    </filter>
  )
  const masque = (id: string, filtreId: string) => (
    <mask
      id={id}
      maskUnits="userSpaceOnUse"
      x={-DEMI_VIEWBOX}
      y={-DEMI_VIEWBOX}
      width={COTE_VIEWBOX}
      height={COTE_VIEWBOX}
    >
      <rect
        x={-DEMI_VIEWBOX}
        y={-DEMI_VIEWBOX}
        width={COTE_VIEWBOX}
        height={COTE_VIEWBOX}
        filter={`url(#${filtreId})`}
      />
    </mask>
  )
  return (
    <>
      <defs>
        {filtre(`${uid}-fa`, true)}
        {filtre(`${uid}-fb`, false)}
        {masque(`${uid}-ma`, `${uid}-fa`)}
        {masque(`${uid}-mb`, `${uid}-fb`)}
      </defs>
      {image(props.passage.avant.url, `${uid}-ma`)}
      {image(props.passage.apres.url, `${uid}-mb`)}
    </>
  )
}
