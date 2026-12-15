import { describe, expect, it } from 'vitest'
import { BotEngine } from './engine'
import { radiusAtAngle } from './contour'
import { EXPRESSION_BY_ID } from './expressions'
import { REST_GAZE } from './face'
import { SHAPE_BY_ID } from './shapes'
import { SEQUENCE, STATES } from './states'
import type { StateId } from './states'

function anchors(d: string): Array<[number, number]> {
  const out: Array<[number, number]> = []
  const head = /^M(-?[\d.]+) (-?[\d.]+)/.exec(d)

  if (head) {
    out.push([+head[1]!, +head[2]!])
  }

  for (const seg of d.matchAll(/C[-\d. ]+? (-?[\d.]+) (-?[\d.]+)(?=C|Z)/g)) {
    out.push([+seg[1]!, +seg[2]!])
  }

  return out
}

function footprint(d: string) {
  const pts = anchors(d)
  const xs = pts.map((p) => p[0])
  const ys = pts.map((p) => p[1])

  return {
    w: (Math.max(...xs) - Math.min(...xs)) / 100,
    h: (Math.max(...ys) - Math.min(...ys)) / 100,
  }
}

const BOUNDS: Array<[StateId, number, number, number, number]> = [
  ['idle', 0.5, 2.0, 2.0, 0.05],
  ['egg', 0.9, 1.653, 2.0, 0.06],
  ['hexagon', 0.9, 1.82, 2.01, 0.07],
  ['exclaim', 0.9, 0.263, 0.842, 0.03],
  ['alert', 0.8, 0.421, 0.753, 0.04],
  ['sleep', 0.6, 0.317, 0.317, 0.03],
  ['comet', 1.0, 0.258, 0.258, 0.03],
]

describe('silhouettes', () => {
  for (const [id, t, w, h, tol] of BOUNDS) {
    it(`matches the measured bounds of "${id}"`, () => {
      const e = new BotEngine(100, id)
      const { w: gw, h: gh } = footprint(e.sample(t).bodyPath)
      expect(Math.abs(gw - w)).toBeLessThan(tol)
      expect(Math.abs(gh - h)).toBeLessThan(tol)
    })
  }

  it('draws a circle at rest', () => {
    const e = new BotEngine(100, 'idle')
    const { w, h } = footprint(e.sample(0.5).bodyPath)
    expect(Math.abs(w - h)).toBeLessThan(0.03)
  })

  it('points the wide triangle upwards', () => {
    const e = new BotEngine(100, 'play')
    const { w, h } = footprint(e.sample(0.9).bodyPath)
    expect(w).toBeGreaterThan(h)
    expect(Math.abs(w - 1.99)).toBeLessThan(0.08)
  })
})

describe('engine', () => {
  it('returns identical frames at the same time', () => {
    const a = new BotEngine(100, 'orbit')
    const b = new BotEngine(100, 'orbit')
    expect(a.sample(1.3).bodyPath).toBe(b.sample(1.3).bodyPath)

    const first = a.sample(0.7).bodyPath
    a.sample(2.5)
    expect(a.sample(0.7).bodyPath).toBe(first)
  })

  it('replays intermediate frames consistently', () => {
    const e = new BotEngine(100, 'idle')
    e.setState('egg', 1)
    const during = e.sample(1.2).bodyPath
    e.sample(3)
    expect(e.sample(1.2).bodyPath).toBe(during)
  })

  it('handles sample times before a state change', () => {
    const e = new BotEngine(100, 'idle')
    const before = e.sample(0.5).bodyPath
    e.setState('egg', 1)
    expect(e.sample(0.5).bodyPath).toBe(before)
  })

  it('changes the outline over time', () => {
    const e = new BotEngine(100, 'thinking')
    const paths = [0.1, 0.4, 0.8, 1.2].map((t) => e.sample(t).bodyPath)
    expect(new Set(paths).size).toBe(paths.length)
  })

  it('interpolates outlines continuously', () => {
    const e = new BotEngine(100, 'idle')
    e.setState('egg', 1)
    const widths = [1, 1.1, 1.2, 1.3, 1.4].map((t) => footprint(e.sample(t).bodyPath).w)

    for (let i = 1; i < widths.length; i++) {
      expect(widths[i]!).toBeLessThan(widths[i - 1]!)
    }

    expect(widths[0]!).toBeCloseTo(2, 1)
    expect(footprint(e.sample(2).bodyPath).w).toBeCloseTo(1.65, 1)
  })

  it('keeps the body inside the viewBox', () => {
    for (const s of STATES) {
      const e = new BotEngine(100, s.id)

      for (const t of [0.2, 0.9, 1.8, 3]) {
        const pts = anchors(e.sample(t).bodyPath)

        for (const [x, y] of pts) {
          expect(Math.abs(x)).toBeLessThan(158)
          expect(Math.abs(y)).toBeLessThan(158)
        }
      }
    }
  })
})

describe('custom shapes', () => {
  function radii(id: string) {
    return SHAPE_BY_ID.get(id)!.radii
  }

  function height(e: BotEngine, t: number) {
    return footprint(e.sample(t).bodyPath).h
  }

  it('replace the resting silhouette', () => {
    const round = new BotEngine(100, 'idle')
    const droplet = new BotEngine(100, 'idle', radii('droplet'))
    expect(droplet.sample(1).bodyPath).not.toBe(round.sample(1).bodyPath)
  })

  it('preserve states that define their own outline', () => {
    for (const id of ['exclaim', 'alert', 'sleep', 'egg', 'hexagon'] as const) {
      const plain = new BotEngine(100, id)
      const custom = new BotEngine(100, id, radii('droplet'))
      expect(custom.sample(1).bodyPath).toBe(plain.sample(1).bodyPath)
    }
  })

  it('morph smoothly between shapes', () => {
    const e = new BotEngine(100, 'idle', radii('circle'))

    expect(height(e, 1)).toBeCloseTo(2, 1)
    e.setShape(radii('capsule'), 1)

    const steps = [1.06, 1.14, 1.26].map((t) => height(e, t))

    for (let i = 1; i < steps.length; i++) {
      expect(steps[i]!).toBeLessThan(steps[i - 1]!)
    }

    expect(steps[0]!).toBeLessThan(2)
    expect(steps[steps.length - 1]!).toBeGreaterThan(1.24)

    expect(height(e, 1 + BotEngine.SHAPE_MORPH + 0.05)).toBeCloseTo(1.24, 1)
  })

  it('produce deterministic intermediate frames', () => {
    const e = new BotEngine(100, 'idle', radii('circle'))
    e.setShape(radii('capsule'), 1)
    const midpoint = e.sample(1.1).bodyPath

    e.sample(3)
    expect(e.sample(1.1).bodyPath).toBe(midpoint)
  })

  it('keep both eyes inside noncircular bodies', () => {
    for (const id of ['cloud', 'capsule', 'droplet', 'triangle', 'squircle'] as const) {
      const f = new BotEngine(100, 'idle', radii(id)).sample(1)
      expect(f.eyes).toHaveLength(2)

      for (const eye of f.eyes) {
        const parts = /matrix\(([^)]+)\)/.exec(eye.matrix)![1]!.split(',').map(Number)
        const ex = parts[4]!
        const ey = parts[5]!
        const edge = radiusAtAngle(radii(id), Math.atan2(ey, ex)) * 100

        expect(Math.hypot(ex, ey)).toBeLessThan(edge)
      }
    }
  })
})

describe('states', () => {
  it('includes all 14 reference states in the default sequence', () => {
    expect(SEQUENCE).toHaveLength(14)
    expect(new Set(SEQUENCE).size).toBe(14)

    for (const id of SEQUENCE) {
      expect(
        STATES.some((s) => s.id === id),
        id,
      ).toBe(true)
    }
  })

  it('keeps interface transitions separate', () => {
    const outsideSequence = STATES.filter((s) => !SEQUENCE.includes(s.id)).map((s) => s.id)
    expect(outsideSequence).toEqual(['swirl'])
  })

  it('only draws eyes in states with faces', () => {
    const customized: StateId[] = ['idle', 'wink', 'wide', 'notify', 'egg', 'hexagon']
    const baseline: StateId[] = ['thinking', 'alert', 'exclaim', 'sleep']

    for (const id of customized) {
      expect(new BotEngine(100, id).sample(0.9).eyes.length).toBe(2)
    }

    for (const id of baseline) {
      expect(new BotEngine(100, id).sample(0.9).eyes.length).toBe(0)
    }
  })

  it('cuts a notch around the notification badge', () => {
    const f = new BotEngine(100, 'notify').sample(1)
    expect(f.notif).not.toBeNull()
    expect(f.notch).not.toBeNull()

    expect((f.notch!.r - f.notif!.r) / 100).toBeCloseTo(0.054, 2)

    expect(Math.hypot(f.notif!.x, f.notif!.y) / 100).toBeCloseTo(1.003, 1)
  })

  it('draws rings in front of and behind the body', () => {
    const f = new BotEngine(100, 'orbit').sample(1.4)
    expect(f.arcs.length).toBeGreaterThan(3)
    expect(f.arcs.some((a) => a.back.length > 0)).toBe(true)
    expect(f.arcs.some((a) => a.front.length > 0)).toBe(true)
  })

  it('spirals burst particles towards the centre', () => {
    const e = new BotEngine(100, 'burst')

    function radius(t: number) {
      const d = e.sample(t).dots[0]

      return d ? Math.hypot(d.x, d.y) : 0
    }

    expect(radius(0.15)).toBeGreaterThan(radius(0.45))
    expect(radius(0.45)).toBeGreaterThan(0)
  })
})

describe('pointer tracking', () => {
  function eyeX(e: BotEngine, t: number) {
    return +/matrix\([^,]+,[^,]+,[^,]+,[^,]+,(-?[\d.]+)/.exec(e.sample(t).eyes[0]!.matrix)![1]!
  }

  function amplitude(e: BotEngine, from: number, to: number) {
    const xs: number[] = []

    for (let t = from; t <= to; t += 0.1) {
      xs.push(eyeX(e, t))
    }

    return Math.max(...xs) - Math.min(...xs)
  }

  it('uses the original gaze until given a target', () => {
    const plain = new BotEngine(100, 'idle')
    const aim = new BotEngine(100, 'idle')
    aim.setLook(null, 0)
    expect(aim.sample(1).eyes[0]!.matrix).toBe(plain.sample(1).eyes[0]!.matrix)
  })

  it('reaches an absolute yaw', () => {
    const right = new BotEngine(100, 'idle')
    const left = new BotEngine(100, 'idle')
    right.setLook(
      {
        yaw: 45,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    left.setLook(
      {
        yaw: -45,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    const t = 1 + BotEngine.LOOK_MORPH
    expect(eyeX(right, t)).toBeGreaterThan(eyeX(left, t) + 40)
  })

  it('replaces the yaw of the pose', () => {
    const model = EXPRESSION_BY_ID.get('neutral')!

    const leftFacing = {
      ...model,
      gaze: {
        ...model.gaze,
        yaw: -30,
      },
    }

    const rightFacing = {
      ...model,
      gaze: {
        ...model.gaze,
        yaw: 60,
      },
    }

    const circle = SHAPE_BY_ID.get('circle')!.radii

    const a = new BotEngine(100, 'idle', circle, leftFacing)
    const b = new BotEngine(100, 'idle', circle, rightFacing)

    expect(Math.abs(eyeX(a, 1) - eyeX(b, 1))).toBeGreaterThan(40)

    a.setLook(
      {
        yaw: -26,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      1,
    )
    b.setLook(
      {
        yaw: -26,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      1,
    )

    const t = 1 + BotEngine.LOOK_MORPH
    expect(eyeX(a, t)).toBeCloseTo(eyeX(b, t), 5)
  })

  it('finishes a spin on target', () => {
    const direct = new BotEngine(100, 'idle')
    const running = new BotEngine(100, 'idle')
    direct.setLook(
      {
        yaw: -26,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    running.setLook(
      {
        yaw: -26,
        pitch: 0,
        mix: 1,
        spin: 360,
        wander: 0,
      },
      0,
    )
    const t = 1 + BotEngine.LOOK_MORPH

    expect(running.sample(t).eyes[0]!.matrix).toBe(direct.sample(t).eyes[0]!.matrix)

    const mi = new BotEngine(100, 'idle')
    mi.setLook(
      {
        yaw: -26,
        pitch: 0,
        mix: 1,
        spin: 180,
        wander: 0,
      },
      0,
    )
    expect(mi.sample(t).eyes).toHaveLength(0)
  })

  it('keeps both eyes visible at extreme angles', () => {
    for (const yaw of [-42, -26, -10]) {
      for (const pitch of [-3, 10, 23]) {
        const e = new BotEngine(100, 'idle')
        e.setLook(
          {
            yaw,
            pitch,
            mix: 1,
            spin: 0,
            wander: 0,
          },
          0,
        )
        expect(e.sample(1).eyes, `yaw ${yaw} pitch ${pitch}`).toHaveLength(2)
      }
    }
  })

  it('suppresses wander while tracking the pointer', () => {
    const uncapped = new BotEngine(100, 'idle')
    const held = new BotEngine(100, 'idle')
    held.setLook(
      {
        yaw: REST_GAZE.yaw,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )

    expect(amplitude(held, 1, 8)).toBeLessThan(2)
    expect(amplitude(uncapped, 1, 8)).toBeGreaterThan(5 * amplitude(held, 1, 8))
  })

  it('restores the original gaze on release', () => {
    const plain = new BotEngine(100, 'idle')
    const e = new BotEngine(100, 'idle')
    e.setLook(
      {
        yaw: -20,
        pitch: -10,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    e.sample(1)
    e.setLook(null, 1)

    expect(eyeX(e, 1.05)).not.toBeCloseTo(eyeX(plain, 1.05), 1)
    const finished = 1 + BotEngine.LOOK_MORPH
    expect(eyeX(e, finished)).toBeCloseTo(eyeX(plain, finished), 5)
  })

  it('samples the tracking transition deterministically', () => {
    const e = new BotEngine(100, 'idle')
    e.setLook(
      {
        yaw: -18,
        pitch: -8,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      1,
    )
    const midpoint = e.sample(1.1).eyes[0]!.matrix

    e.sample(3)
    expect(e.sample(1.1).eyes[0]!.matrix).toBe(midpoint)
  })

  it('retains automatic drift in thumbnails', () => {
    const e = new BotEngine(100, 'idle')
    expect(amplitude(e, 0, 6)).toBeGreaterThan(4)
  })
})

describe('gaze robustness', () => {
  it('rejects nonfinite targets', () => {
    const valid = new BotEngine(100, 'idle')
    const e = new BotEngine(100, 'idle')
    e.setLook(
      {
        yaw: NaN,
        pitch: 10,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    expect(e.sample(1).eyes[0]!.matrix).toBe(valid.sample(1).eyes[0]!.matrix)

    e.setLook(
      {
        yaw: -26,
        pitch: 10,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      1,
    )
    expect(e.sample(1 + BotEngine.LOOK_MORPH).eyes[0]!.matrix).not.toBe(
      valid.sample(1 + BotEngine.LOOK_MORPH).eyes[0]!.matrix,
    )
  })

  it('retains subtle motion without pointer input', () => {
    function eyeX(e: BotEngine, t: number) {
      return +/matrix\([^,]+,[^,]+,[^,]+,[^,]+,(-?[\d.]+)/.exec(e.sample(t).eyes[0]!.matrix)![1]!
    }

    function amplitude(e: BotEngine) {
      const xs: number[] = []

      for (let t = 1; t <= 8; t += 0.1) {
        xs.push(eyeX(e, t))
      }

      return Math.max(...xs) - Math.min(...xs)
    }

    const withoutPointer = new BotEngine(100, 'idle')
    withoutPointer.setLook(
      {
        yaw: -26,
        pitch: 10,
        mix: 1,
        spin: 0,
        wander: 1,
      },
      0,
    )
    const withPointer = new BotEngine(100, 'idle')
    withPointer.setLook(
      {
        yaw: -26,
        pitch: 10,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )

    expect(eyeX(withoutPointer, 1)).toBeLessThan(0)
    expect(eyeX(withPointer, 1)).toBeLessThan(0)

    expect(amplitude(withoutPointer)).toBeGreaterThan(5 * amplitude(withPointer))
  })
})

describe('reset', () => {
  it('forgets the previous state immediately', () => {
    const blended = new BotEngine(100, 'idle')
    blended.setState('egg', 0)
    const resetEngine = new BotEngine(100, 'idle')
    resetEngine.reset('egg', 0)

    expect(blended.sample(0).bodyPath).not.toBe(resetEngine.sample(0).bodyPath)

    expect(resetEngine.sample(0).bodyPath).toBe(new BotEngine(100, 'egg').sample(0).bodyPath)
  })

  it('sets the specified state start time', () => {
    const early = new BotEngine(100, 'idle')
    early.reset('alert', 0)
    const late = new BotEngine(100, 'idle')
    late.reset('alert', 5)

    expect(early.sample(5).bodyPath).not.toBe(late.sample(5).bodyPath)
    expect(late.state).toBe('alert')
  })

  it('keeps sampling deterministic', () => {
    const e = new BotEngine(100, 'idle')
    e.reset('orbit', 0)
    const early = e.sample(0.3).bodyPath
    e.sample(9)
    expect(e.sample(0.3).bodyPath).toBe(early)
  })
})

describe('interrupted transitions', () => {
  const FRAME = 1 / 60

  function jumpAfter(changes: Array<[StateId, number]>, at: number) {
    const e = new BotEngine(100, 'idle')
    const distances: Array<{ t: number; d: number[] }> = []
    let i = 0

    for (let t = 0; t <= at + 4 * FRAME; t += FRAME) {
      while (i < changes.length && changes[i]![1] <= t + 1e-9) {
        e.setState(changes[i]![0], changes[i]![1])
        i++
      }

      distances.push({
        t,
        d: e.sample(t).eyes.map((y) => {
          const n = y.matrix.match(/-?\d+\.?\d*/g)!.map(Number)

          return Math.hypot(n[4]!, n[5]!)
        }),
      })
    }

    let maxChange = 0

    for (let k = 1; k < distances.length; k++) {
      const a = distances[k - 1]!
      const b = distances[k]!

      if (a.d.length !== b.d.length || b.t <= at || b.t > at + 2.5 * FRAME) {
        continue
      }

      maxChange = Math.max(maxChange, ...a.d.map((v, j) => Math.abs(v - b.d[j]!)))
    }

    return maxChange
  }

  const NORMAL = 14

  it('limits displacement to that of normal transitions', () => {
    const spaced = jumpAfter(
      [
        ['wide', 0.5],
        ['idle', 2],
      ],
      2,
    )
    expect(spaced).toBeLessThan(NORMAL)

    expect(
      jumpAfter(
        [
          ['wide', 0.5],
          ['idle', 0.6],
        ],
        0.6,
      ),
    ).toBeLessThanOrEqual(spaced)
  })

  it('handles consecutive interruptions', () => {
    const series: Array<[StateId, number]> = [
      ['wide', 0.5],
      ['idle', 0.55],
      ['egg', 0.6],
      ['orbit', 0.65],
      ['notify', 0.7],
    ]

    for (const [, at] of series.slice(1)) {
      expect(jumpAfter(series, at), `change at ${at}s`).toBeLessThan(NORMAL)
    }
  })

  it('freezes the eye offset of the custom shape', () => {
    const EPS = 1e-4

    function centers(e: BotEngine, t: number) {
      return e.sample(t).eyes.flatMap((y) => {
        const n = y.matrix.match(/-?\d+\.?\d*(e-?\d+)?/g)!.map(Number)

        return [n[4]!, n[5]!]
      })
    }

    const sequences: StateId[][] = [
      ['notify', 'idle', 'notify'],
      ['wide', 'wink', 'idle'],
      ['wink', 'wide', 'notify'],
    ]

    for (const shape of SHAPE_BY_ID.values()) {
      for (const series of sequences) {
        const e = new BotEngine(100, 'idle', shape.radii, EXPRESSION_BY_ID.get('neutral')!)
        let t = 1

        for (const id of series) {
          const before = centers(e, t - EPS)
          e.setState(id, t)
          const after = centers(e, t + EPS)
          const gap = Math.max(...before.map((v, i) => Math.abs(v - after[i]!)))
          expect(gap, `${shape.id} ${series.join('>')} at ${t}s`).toBeLessThan(0.5)
          t += 0.05
        }
      }
    }
  })

  it('preserves the original timing of spaced transitions', () => {
    const series: Array<[StateId, number]> = [
      ['thinking', 1],
      ['wink', 2],
      ['alert', 3],
    ]

    const withHistory = new BotEngine(100, 'idle')
    let i = 0
    const images: string[] = []

    for (let t = 0; t < 4; t += FRAME) {
      while (i < series.length && series[i]![1] <= t + 1e-9) {
        withHistory.setState(series[i]![0], series[i]![1])
        i++
      }

      images.push(withHistory.sample(t).bodyPath)
    }

    expect(images.every((p) => p.length > 0)).toBe(true)
    expect(new Set(images.slice(-12)).size).toBeGreaterThan(1)
  })
})

describe('interrupted expression changes', () => {
  const EPS = 1e-4

  function centers(e: BotEngine, t: number) {
    return e.sample(t).eyes.flatMap((y) => {
      const n = y.matrix.match(/-?\d+\.?\d*(e-?\d+)?/g)!.map(Number)

      return [n[4]!, n[5]!, y.w, y.h]
    })
  }

  function gap(a: number[], b: number[]) {
    return Math.max(...a.map((v, i) => Math.abs(v - b[i]!)))
  }

  const ids = ['neutral', 'happy', 'sad', 'surprised', 'angry', 'sleepy'] as const

  function expr(id: string) {
    return EXPRESSION_BY_ID.get(id)!
  }

  it('stay continuous across all shapes and sample times', () => {
    for (const shape of SHAPE_BY_ID.values()) {
      for (const [i, a] of ids.entries()) {
        const b = ids[(i + 1) % ids.length]!
        const c = ids[(i + 2) % ids.length]!

        for (const delay of [0.02, 0.08, 0.2, 0.4]) {
          const e = new BotEngine(100, 'idle', shape.radii, expr(a))
          e.setExpression(expr(b), 1)
          const t = 1 + delay
          const before = centers(e, t - EPS)
          e.setExpression(expr(c), t)
          expect(gap(before, centers(e, t + EPS)), `${shape.id} ${a}>${b}>${c} at ${delay}s`).toBeLessThan(
            0.5,
          )
        }
      }
    }
  })

  it('handle repeated interruptions', () => {
    const e = new BotEngine(100, 'idle', SHAPE_BY_ID.get('capsule')!.radii, expr('neutral'))
    let t = 1

    for (const id of [...ids, ...ids]) {
      const before = centers(e, t - EPS)
      e.setExpression(expr(id), t)
      expect(gap(before, centers(e, t + EPS)), `${id} at ${t}s`).toBeLessThan(0.5)
      t += 0.06
    }
  })

  it('preserve spaced transitions', () => {
    const radii = SHAPE_BY_ID.get('cloud')!.radii
    const withHistory = new BotEngine(100, 'idle', radii, expr('neutral'))
    withHistory.setExpression(expr('happy'), 1)
    withHistory.setExpression(expr('sad'), 1.5)
    const withoutHistory = new BotEngine(100, 'idle', radii, expr('happy'))
    withoutHistory.setExpression(expr('sad'), 1.5)

    for (let t = 1.5; t < 2.5; t += 1 / 60) {
      expect(withHistory.sample(t)).toEqual(withoutHistory.sample(t))
    }
  })

  it('checks for rest after morphs and blinks without changing the frame', () => {
    const e = new BotEngine(100, 'idle', SHAPE_BY_ID.get('circle')!.radii, EXPRESSION_BY_ID.get('neutral')!)

    let t = 20

    while (!e.quiet(t)) {
      t += 0.01
    }

    const before = e.sample(t)
    expect(e.quiet(t)).toBe(true)
    expect(e.sample(t)).toEqual(before)

    e.setShape(SHAPE_BY_ID.get('diamond')!.radii, t)
    expect(e.quiet(t + BotEngine.SHAPE_MORPH / 2)).toBe(false)
    e.setExpression(EXPRESSION_BY_ID.get('surprised')!, t)
    expect(e.quiet(t + BotEngine.SHAPE_MORPH / 2)).toBe(false)

    const stateId = STATES.find((s) => s.blinkIn && s.id !== 'idle')!
    e.setState(stateId.id, t)
    expect(e.quiet(t + 0.1)).toBe(false)
    expect(e.quiet(t + 0.01)).toBe(false)

    let quietCount = 0
    let blinking = 0

    for (let u = t + Math.max(stateId.morph, BotEngine.SHAPE_MORPH) + 0.01; u < t + 40; u += 0.01) {
      if (e.quiet(u)) {
        quietCount++
      } else {
        blinking++
      }
    }

    expect(quietCount).toBeGreaterThan(0)
    expect(blinking).toBeGreaterThan(0)
  })
})
