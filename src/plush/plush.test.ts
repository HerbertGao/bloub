import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { BotEngine } from '../core/engine'
import type { BotFrame, Look } from '../core/engine'
import { DEFAULT_EXPRESSION, EXPRESSIONS, EXPRESSION_BY_ID } from '../core/expressions'
import type { BotExpression } from '../core/expressions'
import { blinkScale } from '../core/face'
import { SHAPE_BY_ID } from '../core/shapes'
import { dotPulse, STATE_BY_ID } from '../core/states'
import { ASSET_URLS } from './assets'
import {
  BALL,
  GENERIC_PAD,
  PLUSH_CHARACTERS,
  PLUSH_CHARACTER_BY_ID,
  PLUSH_SHAPES,
  PLUSH_STATES,
  shapeBody,
} from './catalogue'
import type { PlushPad, PlushState } from './catalogue'
import {
  ASLEEP_FACE,
  ASLEEP_LOOK,
  NO_DOTS,
  REST_LOOK,
  SHAKE,
  SHAKE_YAW,
  THINK_LOOK,
  Z_LIFE,
  dotsToggle,
  dotsVisibility,
  engineState,
  enter,
  faceGrowth,
  faceOf,
  failedPads,
  NO_PAD_FADE,
  padFadeLevel,
  padFadeToggle,
  FAILED_ASPECT,
  openEye,
  glide,
  LID_BANDS,
  LID_FRINGE,
  LID_SOFT,
  lidMask,
  restCapsule,
  unsquash,
  morphOf,
  shake,
  sleepZs,
  thinkingDots,
} from './motion'
import type { PadFade, DotsTrack } from './motion'
import { STRIP_LENGTH, STRIP_COUNT, padPieces } from './slices'
import type { PadPiece } from './slices'
import { GRAY_MIDPOINT, parseHex, tintRamp } from './tint'

interface Change {
  t: number
  state?: PlushState
  expression?: BotExpression
}

function filePath(name: string) {
  return fileURLToPath(new URL(`./assets/${name}`, import.meta.url))
}

describe('plush catalogue', () => {
  it('provides a body image for each supported shape', () => {
    expect(PLUSH_SHAPES).toHaveLength(14)
    expect(Object.keys(ASSET_URLS)).toHaveLength(45)

    for (const shape of PLUSH_SHAPES) {
      expect(existsSync(filePath(shapeBody(shape))), shapeBody(shape)).toBe(true)
      expect(ASSET_URLS[shapeBody(shape)], shapeBody(shape)).toBeTruthy()
    }

    expect(existsSync(filePath(BALL))).toBe(true)
  })

  it('provides a body, two pads and a face for each character', () => {
    for (const c of PLUSH_CHARACTERS) {
      expect(SHAPE_BY_ID.has(c.shape), c.id).toBe(true)
      expect(c.ink).toMatch(/^#[0-9a-f]{6}$/)

      for (const name of [c.body, ...c.pads.map((p) => p.file)]) {
        expect(existsSync(filePath(name)), name).toBe(true)
        expect(ASSET_URLS[name], name).toBeTruthy()
      }

      for (const p of c.pads) {
        for (const v of [p.kw, p.kh]) {
          expect(v > 0 && Number.isFinite(v), `${c.id} ${p.file}`).toBe(true)
        }
      }

      expect(c.face.eyes).toHaveLength(2)

      expect(EXPRESSIONS.some((e) => e.id === c.face.id)).toBe(false)
    }

    expect(GENERIC_PAD.dx).toBe(0)
    expect(GENERIC_PAD.dy).toBe(0)
  })

  it('only exposes states that preserve the body', () => {
    for (const s of PLUSH_STATES) {
      const def = STATE_BY_ID.get(engineState(s))!
      expect(def.baseBody, s).toBe(true)
    }
  })
})

describe('plush timings', () => {
  it('match the engine states', () => {
    const source = { asleep: 'sleep', failed: 'idle' } as const

    for (const s of PLUSH_STATES) {
      const id = s === 'asleep' || s === 'failed' ? source[s] : s
      expect(morphOf(s), s).toBe(STATE_BY_ID.get(id)!.morph)
    }
  })

  it('reach the gaze target at the end of the transition', () => {
    const g = glide(REST_LOOK, THINK_LOOK, morphOf('thinking'))
    expect(g(morphOf('thinking'))).toEqual(THINK_LOOK)
    const middle = g(morphOf('thinking') * 0.5)
    expect(middle.mix).toBeGreaterThan(0)
    expect(middle.mix).toBeLessThan(1)
    expect(middle.pitch * middle.mix).toBeCloseTo(THINK_LOOK.pitch * middle.mix)
    expect(g(0)).toEqual(REST_LOOK)
  })

  it('use the thinking state pulse for the dots', () => {
    const track: DotsTrack = {
      ...NO_DOTS,
      phase: 2,
      at: 2,
      from: 0,
      on: true,
    }

    for (let t = 3; t < 6; t += 0.05) {
      const a = thinkingDots(track, t)
      const b = thinkingDots(track, t + 1.5)
      a.forEach((d, i) => {
        expect(b[i]!.r).toBeCloseTo(d.r, 9)
        expect(d.opacity).toBeCloseTo(0.55 + 0.45 * dotPulse(t - 2, i), 9)
      })
    }

    expect(dotsVisibility(track, 2.3)).toBe(1)
  })
})

function playFrames(
  radii: readonly number[] | null,
  face: BotExpression,
  changes: Change[],
  end: number,
  timeStep = 1 / 240,
) {
  const engine = new BotEngine(100, 'idle', radii, face)
  let transitionFrame: Look = REST_LOOK
  let script = glide(REST_LOOK, REST_LOOK, 1)
  let since = 0
  let points: DotsTrack = NO_DOTS

  let faceGeometry = face
  let override: BotExpression | null = null
  let i = 0

  const images: {
    t: number
    frame: BotFrame
    points: ReturnType<typeof thinkingDots>
  }[] = []

  for (let t = 0; t <= end; t += timeStep) {
    while (i < changes.length && changes[i]!.t <= t + 1e-9) {
      const c = changes[i++]!

      if (c.state) {
        engine.setState(engineState(c.state), c.t)
        script = enter(transitionFrame, c.state)
        since = c.t
        points = dotsToggle(points, c.state === 'thinking', c.t, c.state)
        const before = override ?? faceGeometry
        override = faceOf(c.state, face)

        if ((override ?? faceGeometry) !== before) {
          engine.setExpression(override ?? faceGeometry, c.t)
        }
      }

      if (c.expression) {
        faceGeometry = c.expression

        if (!override) {
          engine.setExpression(faceGeometry, c.t)
        }
      }
    }

    transitionFrame = script(t - since)
    engine.setLook(transitionFrame, t, 1 / 60)
    images.push({
      t,
      frame: engine.sample(t),
      points: thinkingDots(points, t),
    })
  }

  return images
}

function eyeConfig(f: BotFrame) {
  return f.eyes.flatMap((e) => {
    const n = e.matrix.slice(7, -1).split(',').map(Number)

    return [n[4]!, n[5]!, e.w, e.h, e.alpha * 100]
  })
}

function largestStep(images: ReturnType<typeof playFrames>) {
  let eyes = 0
  let points = 0

  for (let k = 1; k < images.length; k++) {
    const a = eyeConfig(images[k - 1]!.frame)
    const b = eyeConfig(images[k]!.frame)

    if (a.length === b.length) {
      eyes = Math.max(eyes, ...a.map((v, j) => Math.abs(v - b[j]!)))
    }

    const pa = images[k - 1]!.points
    const pb = images[k]!.points

    for (let j = 0; j < 3; j++) {
      const da = pa[j] ?? { opacity: 0, r: 0 }
      const db = pb[j] ?? { opacity: 0, r: 0 }
      points = Math.max(points, Math.abs(da.opacity - db.opacity), Math.abs(da.r - db.r) * 10)
    }
  }

  return { eyes, points }
}

describe('plush transitions', () => {
  const NEUTRAL = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!
  const FACES: BotExpression[] = [...EXPRESSIONS, ...PLUSH_CHARACTERS.map((c) => c.face)]

  const references = new Map<string, { eyes: number; points: number }>()

  function reference(shape: string) {
    const seen = references.get(shape)

    if (seen) {
      return seen
    }

    let maxChange = { eyes: 0, points: 0 }

    function check(p: { eyes: number; points: number }) {
      maxChange = {
        eyes: Math.max(maxChange.eyes, p.eyes),
        points: Math.max(maxChange.points, p.points),
      }
    }

    const radii = SHAPE_BY_ID.get(shape)!.radii

    for (const a of PLUSH_STATES) {
      for (const b of PLUSH_STATES) {
        check(
          largestStep(
            playFrames(
              radii,
              NEUTRAL,
              [
                { t: 1, state: a },
                { t: 2.5, state: b },
              ],
              4,
            ),
          ),
        )
      }
    }

    for (const a of FACES) {
      for (const b of FACES) {
        check(largestStep(playFrames(radii, a, [{ t: 0.1, expression: b }], 0.6)))
      }
    }

    references.set(shape, maxChange)

    return maxChange
  }

  it(
    'use a continuous reference trajectory',
    {
      timeout: 20_000,
    },
    () => {
      const r = reference('capsule')
      expect(r.eyes).toBeGreaterThan(0.1)
      expect(r.eyes).toBeLessThan(8)
    },
  )

  function random(seed: number) {
    let s = seed

    return () => (s = (s * 1664525 + 1013904223) >>> 0) / 2 ** 32
  }

  it(
    'stay within reference speed even when interrupted',
    {
      timeout: 60_000,
    },
    () => {
      const pick = random(7)

      for (const shape of ['circle', 'capsule', 'triangle', 'cloud', 'diamond'] as const) {
        const radii = SHAPE_BY_ID.get(shape)!.radii

        for (let trial = 0; trial < 6; trial++) {
          const changes: Change[] = []
          let t = 0.5

          for (let n = 0; n < 14; n++) {
            t += pick() < 0.5 ? 0.02 + pick() * 0.25 : 0.6 + pick() * 0.6
            changes.push(
              pick() < 0.5
                ? { t, state: PLUSH_STATES[Math.floor(pick() * PLUSH_STATES.length)]! }
                : { t, expression: FACES[Math.floor(pick() * FACES.length)]! },
            )
          }

          const p = largestStep(playFrames(radii, NEUTRAL, changes, t + 1))
          const message = `${shape} trial ${trial}`
          expect(p.eyes, message).toBeLessThanOrEqual(reference(shape).eyes * 1.05)
          expect(p.points, message).toBeLessThanOrEqual(reference(shape).points * 1.05 + 1e-9)
        }
      }
    },
  )

  it('keep the failure shake and falling asleep within bounds', () => {
    for (const shape of ['circle', 'capsule', 'triangle'] as const) {
      const radii = SHAPE_BY_ID.get(shape)!.radii

      for (const a of PLUSH_STATES) {
        for (const b of ['failed', 'asleep'] as const) {
          const p = largestStep(
            playFrames(
              radii,
              NEUTRAL,
              [
                { t: 1, state: a },
                { t: 2.5, state: b },
              ],
              4,
            ),
          )
          expect(p.eyes, `${shape} ${a} -> ${b}`).toBeLessThanOrEqual(reference(shape).eyes * 1.05)
        }
      }
    }
  })

  it('preserve both position and pulse across rapid thinking changes', () => {
    const images = playFrames(
      null,
      NEUTRAL,
      [
        { t: 1, state: 'thinking' },
        { t: 1.1, state: 'idle' },
        { t: 1.15, state: 'thinking' },
      ],
      3,
    )
    expect(largestStep(images).points).toBeLessThanOrEqual(reference('circle').points * 1.05)
  })
})

describe('tint', () => {
  it('matches the requested color at median gray', () => {
    for (const hex of ['#3b93f0', '#e45206', '#22c377', '#0a0a0c', '#f1efe9']) {
      const ramp = tintRamp(hex)
      const g = Math.round(GRAY_MIDPOINT * 255)
      const [r, v, b] = parseHex(hex)

      expect(Math.abs(ramp[g * 3]! - r)).toBeLessThanOrEqual(2)
      expect(Math.abs(ramp[g * 3 + 1]! - v)).toBeLessThanOrEqual(2)
      expect(Math.abs(ramp[g * 3 + 2]! - b)).toBeLessThanOrEqual(2)
    }
  })

  it('shades recesses and brightens fibers', () => {
    const ramp = tintRamp('#3b93f0')

    function l(g: number) {
      return ramp[g * 3]! + ramp[g * 3 + 1]! + ramp[g * 3 + 2]!
    }

    for (let g = 1; g < 256; g++) {
      expect(l(g)).toBeGreaterThanOrEqual(l(g - 1))
    }

    expect(l(0)).toBe(0)
  })
})

describe('asleep and failed', () => {
  it('preserve the resting body', () => {
    expect(engineState('asleep')).toBe('idle')
    expect(engineState('failed')).toBe('idle')
  })

  it('use closed eyes without blinks during sleep', () => {
    expect(ASLEEP_FACE.eyes.every((e) => e.w > e.h * 3)).toBe(true)
    const engine = new BotEngine(100, 'idle', null, ASLEEP_FACE)
    engine.setLook(ASLEEP_LOOK, 0, 1 / 60)
    const heights = new Set<string>()

    for (let t = 0.1; t < 20; t += 1 / 120) {
      for (const e of engine.sample(t).eyes) {
        const n = e.matrix.slice(7, -1).split(',').map(Number)
        heights.add(Math.hypot(n[2]!, n[3]!).toFixed(2))
      }
    }

    const values = [...heights].map(Number)
    expect(Math.min(...values) / Math.max(...values)).toBeGreaterThan(0.85)
  })

  it('preserve the original frame when blink is omitted', () => {
    const a = new BotEngine(100, 'idle', null, null)
    const b = new BotEngine(100, 'idle', null, null)
    a.setLook(REST_LOOK, 0)
    b.setLook(
      {
        ...REST_LOOK,
        blink: 1,
      },
      0,
    )

    for (let t = 0; t < 12; t += 0.01) {
      expect(JSON.stringify(b.sample(t))).toBe(JSON.stringify(a.sample(t)))
    }
  })

  it('start and finish the failure shake at zero', () => {
    expect(shake(0)).toBe(0)
    expect(shake(SHAKE)).toBe(0)
    let maxChange = 0

    for (let t = 0; t < SHAKE; t += 0.005) {
      maxChange = Math.max(maxChange, Math.abs(shake(t)))
    }

    expect(maxChange).toBeGreaterThan(SHAKE_YAW * 0.6)
    expect(maxChange).toBeLessThanOrEqual(SHAKE_YAW)

    const g = enter(REST_LOOK, 'failed')
    expect(g(SHAKE + 1)).toEqual(glide(REST_LOOK, REST_LOOK, morphOf('failed'))(SHAKE + 1))
  })

  it('preserve eye pad proportions on failure', () => {
    const sad = EXPRESSION_BY_ID.get('sad')!
    const bases = [...PLUSH_CHARACTERS.map((c) => c.face), EXPRESSION_BY_ID.get('neutral')!]

    for (const base of bases) {
      const face = faceOf('failed', base)!
      const source = base.eyes[openEye(base)]
      expect(face).toBe(faceOf('failed', base))
      expect(face.split).toBe(base.split)
      expect(face.gaze).toEqual(sad.gaze)
      face.eyes.forEach((eye, i) => {
        expect(eye.w).toBe(source.w)
        const round = source.w / source.h > 0.6 && source.w / source.h < 1.7
        expect(eye.h).toBeCloseTo(round ? source.w / FAILED_ASPECT : source.h, 12)

        expect(eye.w / eye.h < 0.6 || eye.w / eye.h > 1.7).toBe(true)
        expect(eye.tilt).toBe(sad.eyes[i]!.tilt)
        expect(source.w * source.h).toBeGreaterThanOrEqual(base.eyes[i]!.w * base.eyes[i]!.h)
      })
    }

    for (const c of PLUSH_CHARACTERS) {
      const [a, b] = failedPads(c.pads, c.face)
      const p = c.pads[openEye(c.face)]
      expect([a.file, b.file]).toEqual([p.file, p.file])
      expect([a.dx, b.dx]).toEqual([c.pads[0].dx, c.pads[1].dx])
    }
  })

  it('crossfade pads continuously even on interruption', () => {
    const vita = PLUSH_CHARACTER_BY_ID.get('vita')!
    const originalPads = vita.pads
    const sadPads = failedPads(originalPads, vita.face)
    expect(sadPads[1].file).not.toBe(originalPads[1].file)

    const switches: [number, readonly [PlushPad, PlushPad]][] = [
      [1, originalPads],
      [1.15, sadPads],
      [1.2, originalPads],
    ]

    let fade: PadFade = NO_PAD_FADE
    let currentPads: readonly [PlushPad, PlushPad] = originalPads

    function original(t: number) {
      const v = padFadeLevel(fade, t)

      return currentPads === originalPads ? v : fade.from === originalPads ? 1 - v : 0
    }

    let before = original(0)
    let j = 0
    let maxChange = 0

    for (let t = 0; t < 2.5; t += 1 / 240) {
      while (j < switches.length && switches[j]![0] <= t) {
        const [at, since] = switches[j++]!
        fade = padFadeToggle(fade, since, at)
        currentPads = since === originalPads ? sadPads : originalPads
      }

      const v = original(t)
      maxChange = Math.max(maxChange, Math.abs(v - before))
      before = v
    }

    expect(maxChange).toBeLessThanOrEqual(5 / (BotEngine.SHAPE_MORPH * 240) + 1e-9)
    expect(original(2.5)).toBe(0)
  })

  it('move sleep symbols upwards within the frame and wrap smoothly', () => {
    const track: DotsTrack = {
      ...NO_DOTS,
      phase: 0,
      at: 0,
      from: 1,
      on: true,
    }

    let previousPads = sleepZs(track, 0)

    for (let t = 1 / 240; t < Z_LIFE * 2; t += 1 / 240) {
      const zs = sleepZs(track, t)

      for (const z of zs) {
        expect(Math.abs(z.x) + z.size / 2 + 0.05).toBeLessThan(1.58)
        expect(Math.abs(z.y) + z.size / 2 + 0.05).toBeLessThan(1.58)
      }

      function sum(l: typeof zs) {
        return l.reduce((a, z) => a + z.opacity, 0)
      }

      expect(Math.abs(sum(zs) - sum(previousPads))).toBeLessThan(0.05)
      previousPads = zs
    }

    const a = sleepZs(track, 7.3)
    const b = sleepZs(track, 7.3 + Z_LIFE)
    expect(b).toHaveLength(a.length)
    a.forEach((z, i) => {
      for (const k of ['x', 'y', 'size', 'opacity'] as const) {
        expect(b[i]![k]).toBeCloseTo(z[k], 9)
      }
    })
  })

  it('scale both the face and the eye gap with eyeScale', () => {
    const e = new BotEngine(
      100,
      'idle',
      SHAPE_BY_ID.get('squircle')!.radii,
      EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!,
    )

    function eyeConfig(m: number[], w: number, h: number) {
      return { m, w, h }
    }

    function numbers(s: string) {
      return (s.match(/-?[\d.]+/g) ?? []).map(Number)
    }

    for (let t = 0.5; t < 12; t += 0.37) {
      const eyes = e.sample(t).eyes.map((y) => eyeConfig(numbers(y.matrix), y.w, y.h))

      if (eyes.length < 2) {
        continue
      }

      expect(faceGrowth(eyes, 1)).toEqual([
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ])

      const k = 1.35
      const d = faceGrowth(eyes, k)
      const [a, b] = eyes as [ReturnType<typeof eyeConfig>, ReturnType<typeof eyeConfig>]

      function center(o: ReturnType<typeof eyeConfig>, i: number) {
        return {
          x: o.m[4]! + d[i]!.x,
          y: o.m[5]! + d[i]!.y,
        }
      }

      const initialGap = Math.hypot(a.m[4]! - b.m[4]!, a.m[5]! - b.m[5]!)
      const ca = center(a, 0)
      const cb = center(b, 1)
      expect(Math.hypot(ca.x - cb.x, ca.y - cb.y)).toBeCloseTo(k * initialGap, 6)

      const fx = (a.m[4]! + b.m[4]!) / 2
      const fy = (a.m[5]! + b.m[5]!) / 2
      const n = Math.hypot(fx, fy)
      const ux = fx / n
      const uy = fy / n

      function edge(o: ReturnType<typeof eyeConfig>, c: { x: number; y: number }, s: number) {
        const [m0, m1, m2, m3] = o.m as [number, number, number, number]

        return (
          c.x * ux +
          c.y * uy +
          s * Math.hypot((o.w / 2) * (m0 * ux + m1 * uy), (o.h / 2) * (m2 * ux + m3 * uy))
        )
      }

      const before = Math.max(
        edge(a, { x: a.m[4]!, y: a.m[5]! }, 1),
        edge(b, { x: b.m[4]!, y: b.m[5]! }, 1),
      )

      const after = Math.max(edge(a, ca, k), edge(b, cb, k))
      expect(after).toBeCloseTo(before, 6)
    }
  })
})

describe('pad slices', () => {
  const R = 100
  const eyePads = [GENERIC_PAD, ...PLUSH_CHARACTERS.flatMap((c) => c.pads)]

  const targets = [...EXPRESSIONS, ...PLUSH_CHARACTERS.map((c) => c.face)]
    .flatMap((e) => e.eyes.map((o) => [o.w * R, o.h * R] as const))
    .flatMap(
      ([w, h]) =>
        [
          [w, h],
          [w, h * 0.05],
        ] as const,
    )

  function within(m: PadPiece, x: number, y: number) {
    return x > m.x && x < m.x + m.w && y > m.y && y < m.y + m.h
  }

  function source(ms: PadPiece[], x: number, y: number) {
    const onAxis = ms.filter((m) => within(m, x, y))

    if (onAxis.length !== 1) {
      return { n: onAxis.length }
    }

    const m = onAxis[0]!
    const [vx, vy, vw, vh] = m.viewBox.split(' ').map(Number) as [number, number, number, number]

    return {
      n: 1,
      m,
      sx: vx + ((x - m.x) / m.w) * vw,
      sy: vy + ((y - m.y) / m.h) * vh,
    }
  }

  function extent(ms: PadPiece[]): number[] {
    return [
      Math.min(...ms.map((m) => m.x)),
      Math.max(...ms.map((m) => m.x + m.w)),
      Math.min(...ms.map((m) => m.y)),
      Math.max(...ms.map((m) => m.y + m.h)),
    ]
  }

  it('use two mirrored halves on round eyes', () => {
    for (const p of eyePads) {
      for (const c of [p.shortSide * R, 37]) {
        const ms = padPieces(p, c, c)
        const Sx = p.kw * c
        const T = Sx + 2 * STRIP_LENGTH * c

        const expected = [
          ['x', -Sx / 2, (-p.kh * c) / 2, Sx / 2, p.kh * c, 0, 0, Sx / 2 / T, 1],
          ['x', 0, (-p.kh * c) / 2, Sx / 2, p.kh * c, (T - Sx / 2) / T, 0, Sx / 2 / T, 1],
        ] as const
        expect(ms).toHaveLength(2)
        ms.forEach((m, i) => {
          const [src, ...v] = expected[i]!
          expect(m.src).toBe(src)
          const vu = [m.x, m.y, m.w, m.h, ...m.viewBox.split(' ').map(Number)]
          v.forEach((x, j) => expect(vu[j]).toBeCloseTo(x, 9))
        })
      }
    }
  })

  it(
    'cover the capsule without gaps or overlaps at every scale',
    {
      timeout: 30_000,
    },
    () => {
      for (const p of eyePads) {
        for (const [w, h] of targets) {
          const ms = padPieces(p, w, h)
          const shortSide = Math.min(w, h)
          const horizontal = w >= h
          const e = (Math.max(w, h) - shortSide) / 2
          const Sa = (horizontal ? p.kw : p.kh) * shortSide
          const L = STRIP_LENGTH * shortSide
          const T = Sa + 2 * L
          const [x0, x1, y0, y1] = extent(ms) as [number, number, number, number]

          expect(x1 - x0).toBeCloseTo(p.kw * shortSide + (horizontal ? 2 * e : 0), 6)
          expect(y1 - y0).toBeCloseTo(p.kh * shortSide + (horizontal ? 0 : 2 * e), 6)
          expect(ms.length).toBeLessThanOrEqual(2 + 2 * STRIP_COUNT)

          for (const m of ms) {
            expect(m.src).toBe(horizontal ? 'x' : 'y')

            const [, , vw, vh] = m.viewBox.split(' ').map(Number) as [number, number, number, number]
            const k = (horizontal ? m.w / vw : m.h / vh) / T

            if (e <= STRIP_COUNT * L) {
              expect(k).toBeCloseTo(1, 9)
            } else {
              expect([1, e / STRIP_COUNT / L].some((v) => Math.abs(k - v) < 1e-9)).toBe(true)
            }
          }

          for (let i = 1; i < 24; i++) {
            for (let j = 1; j < 24; j++) {
              const x = x0 + ((x1 - x0) * (i + 0.37)) / 24.5
              const y = y0 + ((y1 - y0) * (j + 0.61)) / 24.5
              const s = source(ms, x, y)
              expect(s.n).toBe(1)

              if (horizontal) {
                expect(s.sy).toBeCloseTo((y - y0) / (y1 - y0), 9)
              } else {
                expect(s.sx).toBeCloseTo((x - x0) / (x1 - x0), 9)
              }
            }
          }

          function textureRegion(v: number): [string, number] {
            const c = v * T - Sa / 2

            return c < -1e-6 * shortSide || c > 2 * L + 1e-6 * shortSide
              ? ['end', v]
              : ['strip', Math.min(c, 2 * L - c) / shortSide]
          }

          const d = 1e-7 * shortSide

          for (const m of ms) {
            const [vx, vy, vw, vh] = m.viewBox.split(' ').map(Number) as [number, number, number, number]
            const [v0, v1] = horizontal ? [vx, vx + vw] : [vy, vy + vh]
            const a = horizontal ? m.x + m.w : m.y + m.h

            if (a >= (horizontal ? x1 : y1) - 1e-9) {
              expect(v1).toBeCloseTo(1, 9)
              continue
            }

            expect(v0 > 1e-6 || (horizontal ? m.x : m.y) <= (horizontal ? x0 : y0) + 1e-9).toBe(true)
            expect(v1).toBeLessThan(1 - 1e-6)

            const [xBefore, yBefore, xAfter, yAfter] = horizontal
              ? [a - d, 0, a + d, 0]
              : [0, a - d, 0, a + d]
            const before = source(ms, xBefore, yBefore)
            const after = source(ms, xAfter, yAfter)
            const [beforeRegion, beforeOffset] = textureRegion(horizontal ? before.sx! : before.sy!)
            const [afterRegion, afterOffset] = textureRegion(horizontal ? after.sx! : after.sy!)

            expect(beforeRegion, `${p.file} ${w}x${h} at ${a}`).toBe(afterRegion)
            expect(Math.abs(beforeOffset - afterOffset), `${p.file} ${w}x${h} at ${a}`).toBeLessThan(1e-5)
          }
        }
      }
    },
  )

  it(
    'stay continuous during expression changes',
    {
      timeout: 20_000,
    },
    () => {
      for (const p of eyePads) {
        const c = p.shortSide * R

        for (const [w1, h1] of targets) {
          const N = 100
          let before = extent(padPieces(p, c, c))

          for (let k = 1; k <= N; k++) {
            const w = c + ((w1 - c) * k) / N
            const h = c + ((h1 - c) * k) / N
            const after = extent(padPieces(p, w, h))
            const timeStep = Math.max(Math.abs(w1 - c), Math.abs(h1 - c)) / N

            for (let i = 0; i < 4; i++) {
              expect(Math.abs(after[i]! - before[i]!)).toBeLessThan(
                2 * timeStep * Math.max(p.kw, p.kh) + 1e-9,
              )
            }

            before = after
          }
        }
      }
    },
  )

  function dimensions(name: string): [number, number] {
    const b = readFileSync(filePath(name))
    const type = b.toString('ascii', 12, 16)

    if (type === 'VP8X') {
      return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)]
    }

    if (type === 'VP8L') {
      const v = b.readUInt32LE(21)

      return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]
    }

    return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff]
  }

  it('match the catalogue dimensions of every bitmap', () => {
    for (const p of eyePads) {
      expect(p.file).toBe(p.images.x)

      for (const [name, fw, fh] of [
        [p.images.x, p.kw + 2 * STRIP_LENGTH, p.kh],
        [p.images.y, p.kw, p.kh + 2 * STRIP_LENGTH],
      ] as const) {
        expect(existsSync(filePath(name)), name).toBe(true)
        expect(ASSET_URLS[name], name).toBeTruthy()
        const [W, H] = dimensions(name)
        expect(Math.abs(fw / fh - W / H) * H, name).toBeLessThan(1)
      }
    }
  })
})

describe('eyelids', () => {
  function mul(a: readonly number[], b: readonly number[]) {
    return [
      a[0]! * b[0]! + a[2]! * b[1]!,
      a[1]! * b[0]! + a[3]! * b[1]!,
      a[0]! * b[2]! + a[2]! * b[3]!,
      a[1]! * b[2]! + a[3]! * b[3]!,
    ]
  }

  function eyeConfig(tilt: number, ax: number, ay: number, k: number) {
    const t = (tilt * Math.PI) / 180
    const L0 = mul([ax, 0, 0, ay], [Math.cos(t), Math.sin(t), -Math.sin(t), Math.cos(t)])

    return mul([1, 0, 0, k], L0)
  }

  const G = { x: 12, y: 2 }
  const I = { x: 20, y: 8 }

  it('omit masks and correction when fully open', () => {
    expect(lidMask(eyeConfig(28, 0.9, 1.05, 1), 1, 1, G, I)).toBeNull()
    expect(unsquash(eyeConfig(28, 0.9, 1.05, 1), 1)).toBeUndefined()
  })

  it('preserve the open eye transform beneath the lid', () => {
    for (const tilt of [-35, -26, 0, 3, 17, 28, 35]) {
      for (const [ax, ay] of [
        [1, 1],
        [0.86, 1.04],
        [1.1, 0.93],
      ] as const) {
        const L0 = eyeConfig(tilt, ax, ay, 1)

        for (const k of [0.06, 0.2, 0.455, 0.8, 0.999]) {
          const L = eyeConfig(tilt, ax, ay, k)
          const C = unsquash([...L, 3, -4], k)!
            .slice(7, -1)
            .split(',')
            .map(Number)
          expect(C.slice(4)).toEqual([0, 0])
          mul(L, C).forEach((v, i) => expect(v).toBeCloseTo(L0[i]!, 9))
        }
      }
    }
  })

  function inside(b: { w: number; h: number; r: number }, x: number, y: number) {
    return (
      Math.hypot(Math.max(0, Math.abs(x) - (b.w - b.r)), Math.max(0, Math.abs(y) - (b.h - b.r))) <=
      b.r + 1e-6
    )
  }

  it('cover the eye continuously through the blink', () => {
    function pose(k: number) {
      return lidMask([...eyeConfig(17, 0.9, 1.05, k), 3, -4], k, 1, G, I)!
    }

    expect([pose(0.5).x, pose(0.5).y]).toEqual([3, -4])

    const opened = pose(1 - 1e-9)
    expect(opened.s).toBeCloseTo(1, 6)
    const core = opened.bands.at(-1)!
    expect(core.alpha).toBe(1)
    expect(inside(core, I.x, I.y)).toBe(true)

    expect(pose(blinkScale(0)).s).toBe(0)

    const fringe = LID_FRINGE * 2 * Math.min(G.x, G.y)
    const mi = pose(blinkScale(0.5)).bands.at(-1)!
    expect(mi.w - G.x - fringe).toBeLessThan(0.1 * (I.x - G.x))
    expect(mi.r - Math.min(G.x, G.y)).toBeCloseTo(mi.w - G.x, 9)

    expect(pose(blinkScale(0)).bands.at(-1)!.w - G.x).toBeCloseTo(fringe, 9)

    let before = pose(blinkScale(0))

    for (let k = blinkScale(0) + 0.002; k < 1; k += 0.002) {
      const p = pose(k)
      expect(p.s).toBeGreaterThan(before.s)
      expect(p.s - before.s).toBeLessThan(0.01)
      p.bands.forEach((b, i) => {
        expect(b.w).toBeGreaterThanOrEqual(before.bands[i]!.w)
        expect(b.w - before.bands[i]!.w).toBeLessThan(0.01 * (I.x + I.y))
      })
      before = p
    }
  })

  it('soften edges with evenly spaced opacity bands', () => {
    const { bands } = lidMask(eyeConfig(0, 1, 1, 0.5), 0.5, 1, G, I)!
    expect(bands).toHaveLength(LID_BANDS)

    for (let i = 1; i < bands.length; i++) {
      const o = bands[i - 1]!.w - bands[i]!.w
      expect(o).toBeCloseTo((LID_SOFT * 2 * Math.min(G.x, G.y)) / LID_BANDS, 9)
      expect(bands[i - 1]!.h - bands[i]!.h).toBeCloseTo(o, 9)
      expect(bands[i - 1]!.r - bands[i]!.r).toBeCloseTo(o, 9)
    }

    let remaining = 1
    bands.forEach((b, i) => {
      remaining *= 1 - b.alpha
      expect(1 - remaining).toBeCloseTo((i + 1) / LID_BANDS, 9)
    })
  })

  it('represent sleepy eyes with a shorter capsule at rest', () => {
    const resting = blinkScale(0.42)

    for (const tilt of [0, 17, -26]) {
      const L = eyeConfig(tilt, 0.95, 1.02, resting)

      expect(lidMask(L, resting, resting, G, I)).toBeNull()
      const t = restCapsule(L, resting, resting, 2 * G.x, 2 * G.y)
      const L0 = eyeConfig(tilt, 0.95, 1.02, 1)
      expect(t.w / (2 * G.x)).toBeCloseTo(Math.hypot(L[0]!, L[1]!) / Math.hypot(L0[0]!, L0[1]!), 9)
      expect(t.h / (2 * G.y)).toBeCloseTo(Math.hypot(L[2]!, L[3]!) / Math.hypot(L0[2]!, L0[3]!), 9)

      const exact = lidMask(eyeConfig(tilt, 0.95, 1.02, resting - 1e-9), resting - 1e-9, resting, G, I)!
      expect(exact.s).toBeCloseTo(1, 6)
      expect(inside(exact.bands.at(-1)!, I.x, I.y)).toBe(true)
      expect(lidMask(eyeConfig(tilt, 0.95, 1.02, blinkScale(0)), blinkScale(0), resting, G, I)!.s).toBe(0)
    }

    expect(restCapsule(eyeConfig(17, 1, 1, 1), 1, 1, 24, 4)).toEqual({ w: 24, h: 4 })
  })
})
