import { describe, expect, it } from 'vitest'
import { BotEngine } from './engine'
import type { RenderedEye } from './engine'
import { eyeOffset, TEST_HELPERS } from './eyeFit'
import { EXPRESSIONS } from './expressions'
import { DEFAULT_SHAPE, SHAPES, SHAPE_BY_ID } from './shapes'
import { STATES } from './states'
import type { StateId } from './states'

const R = 100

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

function eyeContour(eye: RenderedEye, N = 32) {
  const g = eye.d.match(/-?\d+\.?\d*/g)!.map(Number)
  const hw = Math.abs(g[0]!)
  const r = Math.abs(g[2]!)
  const straight = Math.abs(g[1]!)
  const m = eye.matrix.match(/-?\d+\.?\d*/g)!.map(Number)
  const [a, b, c, d, e, f] = m as [number, number, number, number, number, number]
  const out: Array<{ x: number; y: number }> = []

  for (let i = 0; i < N; i++) {
    const u = (i / N) * 4
    let x: number
    let y: number

    if (u < 1) {
      const t = Math.PI * (u - 0.5)
      x = Math.cos(t) * r
      y = -straight + Math.sin(t) * r
    } else if (u < 2) {
      x = hw
      y = -straight + (u - 1) * 2 * straight
    } else if (u < 3) {
      const t = Math.PI * (u - 2 + 0.5)
      x = Math.cos(t) * r
      y = straight + Math.sin(t) * r
    } else {
      x = -hw
      y = straight - (u - 3) * 2 * straight
    }

    out.push({ x: a * x + c * y + e, y: b * x + d * y + f })
  }

  return out
}

const SAMPLE_TIMES = 60
const STEP_SIZE = 1 / 20

function overflow(state: StateId, radii: number[], expr: (typeof EXPRESSIONS)[number] | null) {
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

      expect(eyeOffset(circle, state, null)).toEqual({ x: 0, y: 0 })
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
            const n = eye.matrix.match(/-?\d+\.?\d*/g)!.map(Number)

            return { x: n[4]!, y: n[5]! }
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

    function shapeMorph(radii: number[]) {
      return reversals(
        trajectory(() => {
          const e = new BotEngine(R, 'idle', circle, null)
          e.setShape(radii, 0)

          return e
        }),
      )
    }

    function atRest(radii: number[]) {
      return reversals(trajectory(() => new BotEngine(R, 'idle', radii, null), 3))
    }

    function expressionMorphs(radii: number[]) {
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

    expect(expressionMorphs(circle).n, 'circle : morphs d expression').toBe(0)

    for (const bodyShape of SHAPES) {
      expect(atRest(bodyShape.radii).n, `${bodyShape.id} drift at rest`).toBeLessThanOrEqual(
        atRest(circle).n + 1,
      )

      expect(shapeMorph(bodyShape.radii).n, `morph to ${bodyShape.id}`).toBeLessThanOrEqual(
        shapeMorph(circle).n + 1,
      )

      expect(
        expressionMorphs(bodyShape.radii).amplitude,
        `${bodyShape.id} : morphs d expression`,
      ).toBeLessThan(14)
    }
  })

  it('build the offset table within budget', () => {
    const t = performance.now()
    TEST_HELPERS.buildOffsetTable()
    expect(performance.now() - t).toBeLessThan(200)
  })
})
