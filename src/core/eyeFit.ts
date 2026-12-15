import { EXPRESSIONS } from './expressions.js'
import type { BotExpression } from './expressions.js'
import { eyePoses } from './face.js'
import { radiusAtAngle, toPoints } from './contour.js'
import type { Point } from './contour.js'
import { SHAPES } from './shapes.js'
import { STATES } from './states.js'
import type { Pose, StateDef, StateId } from './states.js'

interface FaceGeometry {
  gaze: Pose['gaze']
  split: number
  eyes: Pose['eyes']
}

interface Footprint {
  x: number
  y: number
  ax: number
  ay: number
  r: number
  m: [number, number, number, number]
}

interface FitSample {
  footprints: Footprint[]
  reference: Footprint[]
  contour: Point[]
  calContour: Point[]
}

const R = 100

const YAW_DRIFT = 5.5 + 1.6
const PITCH_DRIFT = 4.2 + 1.3

const X_DRIFT = 0.006
const Y_DRIFT = 0.007

function footprints(faceGeometry: FaceGeometry, sil: Pose['sil'], radii: number[]): Footprint[] {
  const out: Footprint[] = []
  const poses = eyePoses(faceGeometry.gaze, R, faceGeometry.split)

  for (let i = 0; i < 2; i++) {
    const e = poses[i]!

    if (e.depth <= 0.02) {
      continue
    }

    const cfg = faceGeometry.eyes[i]!
    const phi = ((cfg.tilt ?? 0) * Math.PI) / 180
    const cp = Math.cos(phi)
    const sp = Math.sin(phi)
    const ax = e.a * cp + e.c * sp
    const ay = e.b * cp + e.d * sp
    const cx = -e.a * sp + e.c * cp
    const cy = -e.b * sp + e.d * cp

    const hw = Math.max(cfg.w * R, 0.01) / 2
    const hh = Math.max(cfg.h * R, 0.01) / 2
    const r = Math.min(hw, hh)

    const long = hh > hw
    const half = long ? hh - r : hw - r

    const fit = radiusAtAngle(radii, Math.atan2(e.y, e.x) - sil.rot)

    out.push({
      x: e.x * fit,
      y: e.y * fit,
      ax: (long ? cx : ax) * half,
      ay: (long ? cy : ay) * half,
      r,
      m: [ax, ay, cx, cy],
    })
  }

  return out
}

function closestApproach(pts: Point[], x0: number, y0: number, x1: number, y1: number) {
  const sx = x1 - x0
  const sy = y1 - y0
  const len2 = sx * sx + sy * sy
  let best = Infinity
  let vx = 0
  let vy = 0

  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]!
    let t = len2 > 0 ? ((p.x - x0) * sx + (p.y - y0) * sy) / len2 : 0
    t = t < 0 ? 0 : t > 1 ? 1 : t

    const ex = x0 + t * sx - p.x
    const ey = y0 + t * sy - p.y
    const d2 = ex * ex + ey * ey

    if (d2 < best) {
      best = d2
      vx = ex
      vy = ey
    }
  }

  const d = Math.sqrt(best)

  return {
    d,
    ux: d > 1e-9 ? vx / d : 0,
    uy: d > 1e-9 ? vy / d : 0,
  }
}

const DRIFT_MARGIN = Math.hypot(X_DRIFT, Y_DRIFT) * R

// Find the tightest clearance from either projected eye capsule to the body outline.
function worstClearance(pts: Point[], emps: Footprint[], tx: number, ty: number) {
  let margin = Infinity
  let ux = 0
  let uy = 0

  for (const e of emps) {
    const x = e.x + tx
    const y = e.y + ty
    const a = closestApproach(pts, x - e.ax, y - e.ay, x + e.ax, y + e.ay)

    const [m0, m1, m2, m3] = e.m
    const radius = e.r * Math.hypot(m0 * a.ux + m1 * a.uy, m2 * a.ux + m3 * a.uy) + DRIFT_MARGIN

    if (a.d - radius < margin) {
      margin = a.d - radius
      ux = a.ux
      uy = a.uy
    }
  }

  return { margin, ux, uy }
}

const DIRECTIONS = 12
const SEARCH_STEPS = 8

// Search outward in 12 directions, then bisect the smallest shift that clears the contour.
function solveOffsets(samples: FitSample[]): { x: number; y: number } {
  if (!samples.length) {
    return { x: 0, y: 0 }
  }

  function margin(tx: number, ty: number) {
    let m = Infinity

    for (const ep of samples) {
      m = Math.min(m, worstClearance(ep.contour, ep.footprints, tx, ty).margin)
    }

    return m
  }

  let requiredMargin = Infinity

  for (const ep of samples) {
    requiredMargin = Math.min(requiredMargin, worstClearance(ep.calContour, ep.reference, 0, 0).margin)
  }

  let mx = 0
  let my = 0
  const emps = samples[0]!.footprints

  for (const e of emps) {
    mx -= e.x / emps.length
    my -= e.y / emps.length
  }

  const searchRange = Math.max(0.35 * R, Math.hypot(mx, my) * 1.25)

  requiredMargin = Math.min(requiredMargin, margin(mx, my))

  const startValue = margin(0, 0)

  if (startValue >= requiredMargin && startValue >= 0) {
    return { x: 0, y: 0 }
  }

  const targetMargin = Math.max(requiredMargin, 0)

  let bestX = 0
  let bestY = 0
  let bestLength = Infinity

  let fallbackX = 0
  let fallbackY = 0
  let fallbackMargin = startValue

  for (let d = 0; d < DIRECTIONS; d++) {
    const a = (d / DIRECTIONS) * Math.PI * 2
    const ux = Math.cos(a)
    const uy = Math.sin(a)

    if (margin(ux * searchRange, uy * searchRange) < targetMargin) {
      for (const k of [0.3, 0.6, 1]) {
        const m = margin(ux * searchRange * k, uy * searchRange * k)

        if (m > fallbackMargin) {
          fallbackMargin = m
          fallbackX = ux * searchRange * k
          fallbackY = uy * searchRange * k
        }
      }

      continue
    }

    let lower = 0
    let upper = searchRange

    for (let i = 0; i < SEARCH_STEPS; i++) {
      const mid = (lower + upper) / 2

      if (margin(ux * mid, uy * mid) >= targetMargin) {
        upper = mid
      } else {
        lower = mid
      }
    }

    if (upper < bestLength) {
      bestLength = upper
      bestX = ux * upper
      bestY = uy * upper
    }
  }

  const x = bestLength === Infinity ? fallbackX : bestX
  const y = bestLength === Infinity ? fallbackY : bestY

  return { x: +(x / R).toFixed(6), y: +(y / R).toFixed(6) }
}

function faceForPose(def: StateDef, pose: Pose, expr: BotExpression | null): FaceGeometry {
  if (def.baseFace && expr) {
    return {
      gaze: expr.gaze,
      split: expr.split,
      eyes: expr.eyes,
    }
  }

  return {
    gaze: pose.gaze,
    split: pose.split,
    eyes: pose.eyes,
  }
}

function dates(def: StateDef): number[] {
  function signature(p: Pose) {
    return JSON.stringify([p.gaze, p.split, p.eyes, p.sil.rot, p.sil.cx, p.sil.cy, p.sil.sx, p.sil.sy])
  }

  if (signature(def.pose(0)) === signature(def.pose(def.duration))) {
    return [0]
  }

  const n = 3

  return Array.from({ length: n }, (_, i) => (i / (n - 1)) * def.duration)
}

function computeOffset(
  def: StateDef,
  radii: number[],
  expr: BotExpression | null,
): { x: number; y: number } {
  const samples: FitSample[] = []

  for (const t of dates(def)) {
    const pose = def.pose(t)
    const contour = toPoints({ ...pose.sil, radii }, R)
    const calContour = toPoints(pose.sil, R)
    const v = faceForPose(def, pose, expr)

    const extremes: FaceGeometry[] = []

    for (const dy of [-YAW_DRIFT, YAW_DRIFT]) {
      for (const dp of [-PITCH_DRIFT, PITCH_DRIFT]) {
        extremes.push({
          ...v,
          gaze: {
            yaw: v.gaze.yaw + dy,
            pitch: v.gaze.pitch + dp,
            roll: v.gaze.roll,
          },
        })
      }
    }

    for (const c of extremes) {
      samples.push({
        footprints: footprints(c, pose.sil, radii),
        reference: footprints(c, pose.sil, pose.sil.radii),
        contour,
        calContour,
      })
    }
  }

  return solveOffsets(samples)
}

const ZERO_OFFSET = { x: 0, y: 0 } as const

function cacheKey(state: StateId, expr: string | null) {
  return `${state}|${expr ?? ''}`
}

function buildOffsetTable(): Map<number[], Map<string, { x: number; y: number }>> {
  return new Map(
    SHAPES.map((bodyShape) => {
      const byState = new Map<string, { x: number; y: number }>()

      for (const def of STATES) {
        if (!def.baseBody) {
          continue
        }

        const expressions = def.baseFace ? [null, ...EXPRESSIONS] : [null]

        for (const expr of expressions) {
          byState.set(cacheKey(def.id, expr?.id ?? null), computeOffset(def, bodyShape.radii, expr))
        }
      }

      return [bodyShape.radii, byState]
    }),
  )
}

// Precompute a single correction for all gaze extremes. Per-frame corrections cause jitter.
const OFFSETS = buildOffsetTable()

// The lookup uses the original radii array as its key. Custom shapes default to zero correction.
function eyeOffset(radii: number[] | null, state: StateId, expr: string | null): { x: number; y: number } {
  if (!radii) {
    return ZERO_OFFSET
  }

  const byState = OFFSETS.get(radii)

  if (!byState) {
    return ZERO_OFFSET
  }

  return byState.get(cacheKey(state, expr)) ?? byState.get(cacheKey(state, null)) ?? ZERO_OFFSET
}

const TEST_HELPERS = { buildOffsetTable }

export { eyeOffset, TEST_HELPERS }
