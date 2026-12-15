import { describe, expect, it } from 'vitest'
import { BotEngine } from './engine'
import type { RenderedEye } from './engine'
import { eyeOffset } from './eyeFit'
import { EXPRESSIONS, EXPRESSION_BY_ID, blendExpression } from './expressions'
import { lookTarget } from './gaze'
import { DEFAULT_SHAPE, SHAPES, SHAPE_BY_ID } from './shapes'
import { STATES } from './states'
import type { StateId } from './states'

const R = 100
const NEUTRAL = EXPRESSION_BY_ID.get('neutral')!
const SCARED = EXPRESSION_BY_ID.get('scared')!
const CAPSULE = SHAPE_BY_ID.get('capsule')!.radii
const REST = {
  yaw: 0,
  pitch: 0,
  mix: 0,
  spin: 0,
  wander: 1,
}

function bodyContour(d: string) {
  const pts: Array<{ x: number; y: number }> = []

  for (const seg of d.slice(1).split('C')) {
    const n = seg.match(/-?\d+\.?\d*/g)?.map(Number) ?? []

    if (n.length >= 6) {
      pts.push({ x: n[4]!, y: n[5]! })
    } else if (n.length === 2) {
      pts.push({ x: n[0]!, y: n[1]! })
    }
  }

  return pts
}

function inside(poly: Array<{ x: number; y: number }>, x: number, y: number) {
  let on = false

  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!
    const b = poly[j]!

    if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) {
      on = !on
    }
  }

  return on
}

function eyeContour(eye: RenderedEye) {
  const r = Math.min(eye.w, eye.h) / 2
  const dx = eye.w / 2 - r
  const dy = eye.h / 2 - r
  const [a, b, c, d, e, f] = eye.coefficients
  const out: Array<{ x: number; y: number }> = []

  // Each semicircle includes its two endpoints, where the straight edges begin.
  for (const sign of [-1, 1]) {
    for (let i = 0; i <= 16; i++) {
      const t = Math.PI * (i / 16 - (dx > 0 ? 0.5 : 0))
      const x = sign * (dx + Math.cos(t) * r)
      const y = sign * (dy + Math.sin(t) * r)
      out.push({ x: a * x + c * y + e, y: b * x + d * y + f })
    }
  }

  return out
}

const SAMPLE_TIMES = 60
const STEP_SIZE = 1 / 20

function overflow(state: StateId, radii: readonly number[], expr: (typeof EXPRESSIONS)[number] | null) {
  const e = new BotEngine(R, state, radii, expr)
  let maxChange = 0

  for (let i = 0; i < SAMPLE_TIMES; i++) {
    const f = e.sample(i * STEP_SIZE)
    const body = bodyContour(f.bodyPath)

    for (const eye of f.eyes) {
      for (const p of eyeContour(eye)) {
        if (inside(body, p.x, p.y)) {
          continue
        }

        maxChange = Math.max(maxChange, Math.min(...body.map((q) => Math.hypot(q.x - p.x, q.y - p.y))))
      }
    }
  }

  return maxChange
}

const BASE_STATES = STATES.filter((s) => s.baseBody).map((s) => s.id)

const MEASURED_STATES = STATES.filter((s) => !s.baseBody).map((s) => s.id)

describe('custom body shapes', () => {
  it('contain both eyes for every shape', () => {
    const outliers: string[] = []

    for (const state of BASE_STATES) {
      for (const bodyShape of SHAPES) {
        for (const expr of [null, ...EXPRESSIONS]) {
          const result = overflow(state, bodyShape.radii, expr)

          if (result > 0.05) {
            outliers.push(`${state}/${bodyShape.id}/${expr?.id ?? 'pose'} ${result.toFixed(1)}`)
          }
        }
      }
    }

    expect(outliers).toEqual([])
  }, 30_000)

  it('render the default circle identically with or without an explicit shape', () => {
    expect(DEFAULT_SHAPE).toBe('circle')
    const circle = SHAPE_BY_ID.get('circle')!.radii

    for (const state of BASE_STATES) {
      for (const expr of [null, ...EXPRESSIONS]) {
        const customized = new BotEngine(R, state, circle, expr).sample(1)
        const baseline = new BotEngine(R, state, null, expr).sample(1)
        expect(customized.eyes, `${state}/${expr?.id ?? 'pose'}`).toEqual(baseline.eyes)
      }

      expect(eyeOffset(circle, state, NEUTRAL, REST)).toEqual({ x: 0, y: 0 })
    }
  })

  it('preserve states with measured silhouettes', () => {
    for (const state of MEASURED_STATES) {
      const nu = new BotEngine(R, state, null, null).sample(1)

      for (const bodyShape of SHAPES) {
        const custom = new BotEngine(R, state, bodyShape.radii, null).sample(1)
        expect(custom.eyes, `${state}/${bodyShape.id}`).toEqual(nu.eyes)
        expect(custom.bodyPath).toBe(nu.bodyPath)
      }
    }
  })

  it('keep eye size independent of the shape', () => {
    const sizes = new Set(
      SHAPES.map((f) =>
        new BotEngine(R, 'idle', f.radii, null)
          .sample(1)
          .eyes.map((y) => y.d)
          .join('|'),
      ),
    )
    expect(sizes.size).toBe(1)
  })

  it('avoid oscillating corrections', () => {
    const timeStep = 1 / 60

    function trajectory(built: () => BotEngine, duration = BotEngine.SHAPE_MORPH) {
      const e = built()
      const out: Array<Array<{ x: number; y: number }>> = []

      for (let t = 0; t <= duration + timeStep; t += timeStep) {
        out.push(
          e.sample(t).eyes.map((eye) => {
            const [, , , , x, y] = eye.coefficients

            return { x, y }
          }),
        )
      }

      return out
    }

    function reversals(series: Array<Array<{ x: number; y: number }>>) {
      let n = 0
      let amplitude = 0
      const eyes = Math.min(...series.map((f) => f.length))

      for (let j = 0; j < eyes; j++) {
        let px = 0
        let py = 0

        for (let i = 1; i < series.length; i++) {
          const dx = series[i]![j]!.x - series[i - 1]![j]!.x
          const dy = series[i]![j]!.y - series[i - 1]![j]!.y
          const len = Math.hypot(dx, dy)

          if (len <= 0.05) {
            continue
          }

          if ((px || py) && dx * px + dy * py < 0) {
            n++
            amplitude = Math.max(amplitude, len)
          }

          px = dx
          py = dy
        }
      }

      return { n, amplitude }
    }

    const circle = SHAPE_BY_ID.get('circle')!.radii

    function shapeMorph(radii: readonly number[]) {
      return reversals(
        trajectory(() => {
          const e = new BotEngine(R, 'idle', circle, null)
          e.setShape(radii, 0)

          return e
        }),
      )
    }

    function atRest(radii: readonly number[]) {
      return reversals(trajectory(() => new BotEngine(R, 'idle', radii, null), 3))
    }

    function expressionMorphs(radii: readonly number[]) {
      return EXPRESSIONS.map((expr) =>
        reversals(
          trajectory(() => {
            const e = new BotEngine(R, 'idle', radii, EXPRESSIONS[0]!)
            e.setExpression(expr, 0)

            return e
          }),
        ),
      ).reduce(
        (a, b) => ({
          n: a.n + b.n,
          amplitude: Math.max(a.amplitude, b.amplitude),
        }),
        {
          n: 0,
          amplitude: 0,
        },
      )
    }

    expect(expressionMorphs(circle).n, 'circle : expression transitions').toBe(0)

    for (const bodyShape of SHAPES) {
      expect(atRest(bodyShape.radii).n, `${bodyShape.id} drift at rest`).toBeLessThanOrEqual(
        atRest(circle).n + 1,
      )

      expect(shapeMorph(bodyShape.radii).n, `morph to ${bodyShape.id}`).toBeLessThanOrEqual(
        shapeMorph(circle).n + 1,
      )

      expect(
        expressionMorphs(bodyShape.radii).amplitude,
        `${bodyShape.id} : expression transitions`,
      ).toBeLessThan(14)
    }
  })

  it('keeps eyes inside and apart at rest and when tracking a pointer', () => {
    const failures: string[] = []

    for (const shape of SHAPES) {
      for (const expr of EXPRESSIONS) {
        const engine = new BotEngine(R, 'idle', shape.radii, expr)

        function check(label: string) {
          const frame = engine.sample(8.2)
          const body = bodyContour(frame.bodyPath)
          const [left, right] = frame.eyes.map(eyeContour)

          if (!left || !right || Math.max(...left.map((p) => p.x)) >= Math.min(...right.map((p) => p.x))) {
            failures.push(`${shape.id}/${expr.id} ${label} missing or overlapping`)
          } else if ([...left, ...right].some((p) => !inside(body, p.x, p.y))) {
            failures.push(`${shape.id}/${expr.id} ${label} outside`)
          }
        }

        check('rest')

        for (const nx of [-1, 0, 1]) {
          for (const ny of [-1, 0, 1]) {
            engine.setLook(lookTarget({ nx, ny, turnProgress: 1, pointer: true }), 0)
            check(`pointer (${nx}, ${ny})`)
          }
        }
      }
    }

    expect(failures).toEqual([])
  })

  it('keeps wide eyes inside each shape across gaze directions and blinks', () => {
    for (const shape of SHAPES) {
      const engine = new BotEngine(R, 'wide', shape.radii)

      for (const nx of [-1, 0, 1]) {
        for (const ny of [-1, 0, 1]) {
          const look = lookTarget({ nx, ny, turnProgress: 1, pointer: true })
          engine.setLook(look, 0, 0)

          for (const t of [1, 1.481, 1.58]) {
            const frame = engine.sample(t)
            const body = bodyContour(frame.bodyPath)
            const fits = frame.eyes.flatMap(eyeContour).every((p) => inside(body, p.x, p.y))

            expect(frame.eyes).toHaveLength(2)
            expect(fits, `${shape.id} (${nx}, ${ny}) at ${t}s`).toBe(true)
          }
        }
      }
    }
  })

  it('leaves room for gaze drift on a tapered body', () => {
    const engine = new BotEngine(R, 'wide', SHAPE_BY_ID.get('droplet')!.radii)
    engine.setLook(lookTarget({ nx: 1, ny: 1, turnProgress: 1, pointer: false }), 0, 0)

    const frame = engine.sample(53.376)
    const body = bodyContour(frame.bodyPath)
    expect(frame.eyes.flatMap(eyeContour).every((p) => inside(body, p.x, p.y))).toBe(true)
  })

  it('fits custom and blended expressions according to geometry even when their IDs match', () => {
    const baseline = new BotEngine(R, 'idle', CAPSULE, NEUTRAL).sample(1)
    const scared = new BotEngine(R, 'idle', CAPSULE, SCARED).sample(1)
    expect(scared.eyes).not.toEqual(baseline.eyes)

    for (const expr of [{ ...NEUTRAL, id: SCARED.id }, blendExpression(NEUTRAL, SCARED, 0)]) {
      expect(new BotEngine(R, 'idle', CAPSULE, expr).sample(1).eyes).toEqual(baseline.eyes)
    }
  })

  it('avoids jumping when a gaze crosses the center', () => {
    const left = eyeOffset(CAPSULE, 'idle', SCARED, { ...REST, mix: 1, yaw: -0.001 })
    const right = eyeOffset(CAPSULE, 'idle', SCARED, { ...REST, mix: 1, yaw: 0.001 })
    expect(Math.hypot(left.x - right.x, left.y - right.y)).toBeLessThan(0.001)
  })

  it('reuses offsets across frames for the same face and direction', () => {
    const fit = eyeOffset(CAPSULE, 'idle', SCARED, REST)
    expect(eyeOffset(CAPSULE, 'idle', SCARED, REST)).toBe(fit)
  })
})
