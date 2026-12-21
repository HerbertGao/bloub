import type { Look } from './engine.js'
import type { BotExpression } from './expressions.js'
import { eyePoses } from './face.js'
import { radiusAtAngle, toPoints } from './contour.js'
import type { Point } from './contour.js'
import { PITCH, PITCH_MAX, TURN, YAW_MAX } from './gaze.js'
import { clamp, lerp, TAU } from './math.js'
import { STATE_BY_ID } from './states.js'
import type { Pose, StateId } from './states.js'

type FaceGeometry = Pick<Pose, 'gaze' | 'split' | 'eyes'>
type Direction = -1 | 0 | 1

const YAW_DRIFT = 5.5 + 1.6
const PITCH_DRIFT = 4.2 + 1.3

// Fade the far eye out before its projected capsule becomes edge-on.
function eyeVisibility(depth: number) {
  return clamp((depth - 0.02) / 0.1)
}

function sharpBlendWeight(radii: readonly number[], sharpBlend?: number): number {
  if (sharpBlend !== undefined) {
    return sharpBlend
  }

  return sharpPaddingByProfile(radii, false) > 0 ? 1 : 0
}

function tallEyeShrink(tall: number): number {
  const shrunk = clamp(0.365 / tall, 0.79, 0.92)
  const ramp = clamp((tall - 0.48) / 0.4, 0, 1)
  const eased = ramp * ramp * (3 - 2 * ramp)

  return lerp(1, shrunk, eased)
}

function sharpEyeScale(face: FaceGeometry, radii: readonly number[], sharpBlend?: number): number {
  const blend = sharpBlendWeight(radii, sharpBlend)

  if (blend <= 0) {
    return 1
  }

  const tall = Math.max(face.eyes[0]!.h, face.eyes[1]!.h)
  const shrunk = tallEyeShrink(tall)

  return lerp(1, shrunk, blend)
}

// Project the eye centers and local axes together for fitting and rendering.
function projectEyes(face: FaceGeometry, sil: Pose['sil'], scale: number, sharpBlend?: number) {
  const blend = sharpBlendWeight(sil.radii, sharpBlend)
  const poses = eyePoses(face.gaze, scale, face.split)
  const step = TAU / sil.radii.length
  let span = 0

  for (const [i, e] of poses.entries()) {
    const cfg = face.eyes[i]!
    const phi = ((cfg.tilt ?? 0) * Math.PI) / 180
    const cp = Math.cos(phi)
    const sp = Math.sin(phi)
    const { a, b, c, d } = e
    e.a = a * cp + c * sp
    e.b = b * cp + d * sp
    e.c = -a * sp + c * cp
    e.d = -b * sp + d * cp

    const angle = Math.atan2(e.y, e.x) - sil.rot
    const at = radiusAtAngle(sil.radii, angle)
    const smooth =
      (radiusAtAngle(sil.radii, angle - step) + 2 * at + radiusAtAngle(sil.radii, angle + step)) / 4
    const tight = Math.min(at, smooth)
    const fit = lerp(smooth, tight, blend)
    e.x *= fit
    e.y *= fit

    // Horizontal support of the projected capsule, including its rounded ends.
    const r = Math.min(cfg.w, cfg.h)
    span += Math.abs(e.a) * (cfg.w - r) + Math.abs(e.c) * (cfg.h - r) + r * Math.hypot(e.a, e.c)
  }

  const [left, right] = poses

  // Ease the spacing correction in as the far eye rotates into view.
  const visibility = eyeVisibility(Math.min(left.depth, right.depth))
  const halfGap = Math.max(0, ((span / 2 + 0.02) * scale - (right.x - left.x)) / 2) * visibility
  left.x -= halfGap
  right.x += halfGap

  const anchor = sharpEyeScale(face, sil.radii, blend)

  if (anchor !== 1) {
    left.x *= anchor
    left.y *= anchor
    right.x *= anchor
    right.y *= anchor
  }

  return poses
}

// Allow for breathing, rounding and the curvature between consecutive samples.
const PADDING = 0.035
const WIDE_PADDING = 0.12
const ARC_STEPS = 16

function sampleEyes(out: Point[], face: FaceGeometry, sil: Pose['sil'], shift: Point, eyeScale = 1) {
  const poses = projectEyes(face, sil, 1)

  for (const [i, e] of poses.entries()) {
    if (!eyeVisibility(e.depth)) {
      continue
    }

    const cfg = face.eyes[i]!
    const sharpScale = sharpEyeScale(face, sil.radii) * eyeScale
    const w = cfg.w * sharpScale
    const h = cfg.h * sharpScale
    const r = Math.min(w, h) / 2
    const dx = w / 2 - r
    const dy = h / 2 - r
    const cx = e.x + shift.x
    const cy = e.y + shift.y

    for (let j = 0; j < ARC_STEPS; j++) {
      const t = (TAU * (j + 0.5)) / ARC_STEPS
      const u = Math.cos(t)
      const v = Math.sin(t)
      const x = r * u + Math.sign(u) * dx
      const y = r * v + Math.sign(v) * dy
      out.push({ x: cx + e.a * x + e.c * y, y: cy + e.b * x + e.d * y })
    }
  }
}

// Push the whole face in from each protruding point, across all sampled directions.
// Compute once per shape and face so the correction stays fixed during gaze drift.
function solveOffsets(radii: readonly number[], points: Point[], padding: number, iterations = 8): Point {
  let x = 0
  let y = 0

  for (let i = 0; i < iterations; i++) {
    let moved = false

    for (const point of points) {
      const px = point.x + x
      const py = point.y + y
      const d = Math.hypot(px, py)
      const limit = Math.max(0, radiusAtAngle(radii, Math.atan2(py, px)) - padding)

      if (d > limit + 1e-5) {
        const excess = (d - limit) / d
        x -= px * excess
        y -= py * excess
        moved = true
      }
    }

    if (!moved) {
      break
    }
  }

  return { x, y }
}

const polyScratch: Point[] = []

function distToSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number) {
  const dx = bx - ax
  const dy = by - ay
  const len2 = dx * dx + dy * dy

  if (len2 === 0) {
    return Math.hypot(px - ax, py - ay)
  }

  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1)
  const x = ax + t * dx
  const y = ay + t * dy

  return Math.hypot(px - x, py - y)
}

function pointInPoly(poly: readonly Point[], x: number, y: number) {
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

function minDistToPoly(poly: readonly Point[], x: number, y: number) {
  let min = Infinity

  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!
    const b = poly[j]!
    min = Math.min(min, distToSegment(x, y, a.x, a.y, b.x, b.y))
  }

  return min
}

function refinePolyInset(poly: readonly Point[], points: Point[], padding: number, start: Point): Point {
  let x = start.x
  let y = start.y

  for (let iter = 0; iter < 36; iter++) {
    let sx = 0
    let sy = 0
    let n = 0

    for (const point of points) {
      const px = point.x + x
      const py = point.y + y
      const d = Math.hypot(px, py)

      if (d < 1e-6) {
        continue
      }

      const inside = pointInPoly(poly, px, py)
      const edge = minDistToPoly(poly, px, py)
      const deficit = inside ? Math.max(0, padding - edge) : edge + padding

      if (deficit > 1e-4) {
        sx -= (px / d) * deficit
        sy -= (py / d) * deficit
        n++
      }
    }

    if (n === 0) {
      break
    }

    x += sx / n
    y += sy / n
  }

  return { x, y }
}

const ZERO_OFFSET = { x: 0, y: 0 }

interface EyeFitTuning {
  normal: number
  wide: number
}

/** Additional solve padding for sharp radial profiles; registered from `shapes.ts`, not body radii. */
const eyeFitExtra = new WeakMap<readonly number[], EyeFitTuning>()

let sharpPaddingByProfile: (radii: readonly number[], wide: boolean) => number = () => 0

/** Content-based padding for official sparkle/star when radii arrays are not shared by reference. */
function setSharpEyePaddingLookup(lookup: (radii: readonly number[], wide: boolean) => number): void {
  sharpPaddingByProfile = lookup
}

/** Register extra eye inset for a resting shape’s radii array (identity must match engine use). */
function registerEyeFitPadding(radii: readonly number[], normal: number, wide: number = normal): void {
  eyeFitExtra.set(radii, { normal, wide })
}

function extraPadding(radii: readonly number[], wide: boolean): number {
  const extra = eyeFitExtra.get(radii)

  if (extra) {
    return wide ? extra.wide : extra.normal
  }

  return sharpPaddingByProfile(radii, wide)
}

const offsets = new WeakMap<readonly number[], WeakMap<FaceGeometry, Partial<Record<Direction, Point>>>>()
const pointedOffsets = new WeakMap<readonly number[], WeakMap<FaceGeometry, Map<string, Point>>>()
const POINTED_LOOK_CACHE_LIMIT = 64
const presets = new Map(
  [...STATE_BY_ID].filter(([, def]) => def.baseBody).map(([id, def]) => [id, def.pose(0)]),
)

// The tall eyes in the wide state cannot fit the full gaze range with one fixed translation.
// Reduce center travel by 1% of the radius per degree, preserving projection and size.
function wideOffset(base: Point, direction: Direction, yaw: number, pitch: number): Point {
  return {
    x: base.x - clamp(yaw - direction * TURN, -YAW_MAX, YAW_MAX) * 0.01,
    y: base.y + clamp(pitch - PITCH, -PITCH_MAX, PITCH_MAX) * 0.01,
  }
}

function computeOffset(
  face: FaceGeometry,
  radii: readonly number[],
  pose: Pose,
  direction: Direction,
  wideCorner: boolean,
  shapeWide: boolean,
): Point {
  const points: Point[] = []
  const sil = { ...pose.sil, radii }
  const { yaw, pitch, roll } = face.gaze
  const center = direction ? direction * TURN : yaw
  const height = direction ? PITCH : pitch
  const dx = direction ? YAW_MAX : YAW_DRIFT
  const dy = direction ? PITCH_MAX : PITCH_DRIFT

  const sharp = sharpPaddingByProfile(radii, false) > 0
  const rolls = sharp ? [roll - 3, roll, roll + 3] : [roll]

  for (const gazeRoll of rolls) {
    for (const yaw of [center - dx, center, center + dx]) {
      for (const pitch of [height - dy, height, height + dy]) {
        const shift = wideCorner ? wideOffset(ZERO_OFFSET, direction, yaw, pitch) : ZERO_OFFSET
        sampleEyes(points, { ...face, gaze: { yaw, pitch, roll: gazeRoll } }, sil, shift)
      }
    }
  }

  const wideTier = wideCorner || (sharp && (direction !== 0 || shapeWide))
  const pad = (wideCorner ? WIDE_PADDING : PADDING) + extraPadding(radii, wideTier)
  const radial = solveOffsets(radii, points, pad, sharp ? 12 : 8)

  if (!sharp) {
    return radial
  }

  const poly = toPoints(sil, 1, polyScratch)

  let polyInset = wideCorner ? 0.1 : shapeWide ? 0.05 : 0.04

  if (shapeWide && sharpPaddingByProfile(radii, true) >= 0.32) {
    polyInset += 0.035
  }

  const target = pad + polyInset
  let offset = refinePolyInset(poly, points, target, radial)

  return refinePolyInset(poly, points, target, offset)
}

function blendPoint(a: Point, b: Point, t: number): Point {
  return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
}

// Cache source expressions by identity. Blended and custom faces can reuse a preset ID.
function eyeOffset(radii: readonly number[], state: StateId, expr: BotExpression, look: Look): Point {
  const pose = presets.get(state)

  if (!pose) {
    return ZERO_OFFSET
  }

  const face = STATE_BY_ID.get(state)!.baseFace ? expr : pose
  let byFace = offsets.get(radii)

  if (!byFace) {
    byFace = new WeakMap()
    offsets.set(radii, byFace)
  }

  let cache = byFace.get(face)

  if (!cache) {
    cache = {}
    byFace.set(face, cache)
  }

  const shapeWide = state === 'wide'
  const sharp = sharpPaddingByProfile(radii, false) > 0

  const fit = (direction: Direction) => {
    const corner = state === 'wide' && direction !== 0
    const offset = (cache[direction] ??= computeOffset(face, radii, pose, direction, corner, shapeWide))

    return corner && !sharp ? wideOffset(offset, direction, look.yaw, look.pitch) : offset
  }

  const pointed = () => {
    let byFace = pointedOffsets.get(radii)

    if (!byFace) {
      byFace = new WeakMap()
      pointedOffsets.set(radii, byFace)
    }

    let cache = byFace.get(face)

    if (!cache) {
      cache = new Map()
      byFace.set(face, cache)
    }

    const key = `${Math.round(look.yaw * 4)}|${Math.round(look.pitch * 4)}|${shapeWide ? 1 : 0}`
    let hit = cache.get(key)

    if (!hit) {
      hit = computeOffset(
        {
          ...face,
          gaze: {
            yaw: look.yaw,
            pitch: look.pitch,
            roll: face.gaze.roll,
          },
        },
        radii,
        pose,
        0,
        false,
        shapeWide,
      )
      cache.set(key, hit)

      if (cache.size > POINTED_LOOK_CACHE_LIMIT) {
        const stale = cache.keys().next().value

        if (stale !== undefined) {
          cache.delete(stale)
        }
      }
    }

    return hit
  }

  if (look.mix === 0) {
    return fit(0)
  }

  if (sharp) {
    const target = pointed()

    return look.mix === 1 ? target : blendPoint(fit(0), target, look.mix)
  }

  // Pointer targets face left, while a plush thinking pose looks right.
  const t = clamp(0.5 + look.yaw / (2 * (TURN - YAW_MAX)))
  const target = t === 0 ? fit(-1) : t === 1 ? fit(1) : blendPoint(fit(-1), fit(1), t)

  return look.mix === 1 ? target : blendPoint(fit(0), target, look.mix)
}

export {
  eyeOffset,
  eyeVisibility,
  projectEyes,
  registerEyeFitPadding,
  setSharpEyePaddingLookup,
  sharpEyeScale,
}
