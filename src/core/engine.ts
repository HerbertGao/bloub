import { arcRender } from './decor.js'
import type { ArcRender, DotRender } from './decor.js'
import { blendExpression } from './expressions.js'
import type { BotExpression } from './expressions.js'
import { eyeOffset } from './eyeFit.js'
import { blinkScale, eyePoses, liveliness } from './face.js'
import { clamp, easings, lerp, r2 } from './math.js'
import { blend, capsulePath, closedPath, radiusAtAngle, toPoints } from './contour.js'
import type { Point, Silhouette } from './contour.js'
import { STATE_BY_ID } from './states.js'
import type { Pose, StateDef, StateId } from './states.js'

/** An eye projected onto the visible side of the avatar. */
interface RenderedEye {
  /** SVG path data for the eye before projection. */
  d: string
  /** SVG transform that positions, rotates and scales the eye. */
  matrix: string
  /** Opacity after fading the eye near the silhouette edge. */
  alpha: number
  /** Untransformed width in SVG units. */
  w: number
  /** Untransformed height in SVG units. */
  h: number
  /** Vertical scale including the current blink. */
  open: number
  /** Vertical scale of the expression before blinking. */
  rest: number
}

/** Drawing instructions for one sample of the animation. Positions and sizes use SVG units. */
interface BotFrame {
  /** SVG path data for the body outline, computed on first access. */
  bodyPath: string
  /** Opacity of the body from 0 to 1. */
  bodyAlpha: number
  /** Visible eyes in drawing order. Eyes facing away from the viewer are omitted. */
  eyes: RenderedEye[]
  /** Visible particles, including any custom paths and color overrides. */
  dots: DotRender[]
  /** Draw particles before the body when true. */
  dotsBehind: boolean
  /** Orbit paths split into back and front segments for layering around the body. */
  arcs: ArcRender[]
  /** Center and radius of the notification badge, or `null` when absent. */
  notif: { x: number; y: number; r: number } | null
  /** Center and radius of the circular cutout around the badge, or `null` when absent. */
  notch: { x: number; y: number; r: number } | null
}

/** Gaze override applied on top of a pose or expression. */
interface Look {
  /** Target horizontal rotation in degrees. */
  yaw: number
  /** Target vertical rotation in degrees. */
  pitch: number
  /** Blend from the pose direction at 0 to the target direction at 1. */
  mix: number
  /** Additional rotation in degrees subtracted from yaw after blending. */
  spin: number
  /** Automatic gaze drift multiplier. Use 0 to disable drift. */
  wander: number
  /** Blink strength from 0 (disabled) to 1 (full). Defaults to 1. */
  blink?: number
}

const FORCED_BLINK = 0.2

const NO_LOOK: Look = {
  yaw: 0,
  pitch: 0,
  mix: 0,
  spin: 0,
  wander: 1,
}

function lerpLook(a: Look, b: Look, t: number): Look {
  return {
    yaw: lerp(a.yaw, b.yaw, t),
    pitch: lerp(a.pitch, b.pitch, t),
    mix: lerp(a.mix, b.mix, t),
    spin: lerp(a.spin, b.spin, t),
    wander: lerp(a.wander, b.wander, t),
    ...(a.blink === undefined && b.blink === undefined
      ? {}
      : { blink: lerp(a.blink ?? 1, b.blink ?? 1, t) }),
  }
}

function lerpEye(a: Pose['eyes'][number], b: Pose['eyes'][number], t: number) {
  return {
    w: lerp(a.w, b.w, t),
    h: lerp(a.h, b.h, t),
    open: lerp(a.open, b.open, t),
    tilt: lerp(a.tilt ?? 0, b.tilt ?? 0, t),
  }
}

function blendPose(a: Pose, b: Pose, t: number): Pose {
  const out = 1 - t

  return {
    sil: blend(a.sil, b.sil, t),
    offX: lerp(a.offX, b.offX, t),
    offY: lerp(a.offY, b.offY, t),
    gaze: {
      yaw: lerp(a.gaze.yaw, b.gaze.yaw, t),
      pitch: lerp(a.gaze.pitch, b.gaze.pitch, t),
      roll: lerp(a.gaze.roll, b.gaze.roll, t),
    },
    split: lerp(a.split, b.split, t),
    eyes: [lerpEye(a.eyes[0], b.eyes[0], t), lerpEye(a.eyes[1], b.eyes[1], t)],
    eyeAlpha: lerp(a.eyeAlpha, b.eyeAlpha, t),
    bodyAlpha: lerp(a.bodyAlpha, b.bodyAlpha, t),
    dots: [
      ...a.dots.map((d) => ({ ...d, opacity: d.opacity * out })),
      ...b.dots.map((d) => ({ ...d, opacity: d.opacity * t })),
    ],
    arcs: [
      ...a.arcs.map((r) => ({ ...r, id: `a${r.id}`, opacity: r.opacity * out })),
      ...b.arcs.map((r) => ({ ...r, id: `b${r.id}`, opacity: r.opacity * t })),
    ],
    notif: t < 0.5 ? a.notif : b.notif,
    dotsBehind: t < 0.5 ? a.dotsBehind : b.dotsBehind,
  }
}

/**
 * Samples avatar geometry without a DOM or animation loop. Pass times in seconds on the same clock
 * when changing state and sampling frames.
 *
 * @example
 * ```ts
 * import { BotEngine } from '@meowsora/bloub'
 *
 * const engine = new BotEngine()
 * engine.setState('wink', 1)
 * const frame = engine.sample(1.5)
 * ```
 */
class BotEngine {
  /** Resting body radius in output units. */
  readonly scale: number

  private cur: StateId
  private prev: StateId | null = null
  private frozenStart: Pose | null = null
  private frozenOffset: { x: number; y: number } | null = null

  private tCur = 0
  private tPrev = 0
  private posePhase = 0
  private previousPosePhase = 0
  private blinkAt = -10

  private pts: Point[] = []
  private shape: number[] | null = null
  private shapePrev: number[] | null = null
  private shapeAt = -10

  private expr: BotExpression | null = null
  private exprPrev: BotExpression | null = null
  private exprAt = -10

  // Retain each source weight when an expression changes midway through a blend.
  private expressionStart: { id: string | null; weight: number }[] | null = null

  private look: Look = NO_LOOK
  private lookPrev: Look = NO_LOOK
  private lookAt = -10
  private lookMorph = 0.24

  /** Duration of shape and expression transitions in seconds. */
  static readonly SHAPE_MORPH = 0.45

  /** Default duration of a gaze transition in seconds. */
  static readonly LOOK_MORPH = 0.24

  /**
   * Initialize the engine at time zero.
   *
   * @param scale - Resting radius in output units. Defaults to 100.
   * @param initial - Starting state. Defaults to `idle`.
   * @param shape - Sampled radii from a `BotShape`, or `null` for the state silhouette.
   * @param expression - Base face, or `null` for the state face.
   */
  constructor(
    scale = 100,
    initial: StateId = 'idle',
    shape: number[] | null = null,
    expression: BotExpression | null = null,
  ) {
    this.scale = scale
    this.cur = initial
    this.shape = shape
    this.expr = expression
  }

  /** Change the base face at `now` seconds (default 0). Pass `null` to use the state's own face. */
  setExpression(expression: BotExpression | null, now = 0) {
    if (expression === this.expr) {
      return
    }

    const k = (now - this.exprAt) / BotEngine.SHAPE_MORPH

    if (this.expr && this.exprPrev && k >= 0 && k < 1) {
      const t = easings.easeOutQuint(clamp(k))
      const startValue = this.expressionStart ?? [{ id: this.exprPrev.id, weight: 1 }]

      this.expressionStart = [
        ...startValue
          .map(({ id, weight }) => ({ id, weight: weight * (1 - t) }))
          .filter(({ weight }) => weight > 1e-9),
        { id: this.expr.id, weight: t },
      ]

      this.exprPrev = blendExpression(this.exprPrev, this.expr, t)
    } else {
      this.expressionStart = null
      this.exprPrev = this.expr
    }

    this.expr = expression
    this.exprAt = now
  }

  private exprAtTime(now: number): BotExpression | null {
    const to = this.expr
    const from = this.exprPrev

    if (!to || !from) {
      return to
    }

    const k = (now - this.exprAt) / BotEngine.SHAPE_MORPH

    if (k >= 1) {
      return to
    }

    return blendExpression(from, to, easings.easeOutQuint(clamp(k)))
  }

  /**
   * Change the base shape at `now` seconds (default 0). Pass `null` to use the state's own shape.
   * Use the original `BotShape.radii` array to preserve the built-in eye placement corrections.
   */
  setShape(radii: number[] | null, now = 0) {
    if (radii === this.shape) {
      return
    }

    this.shapePrev = this.shape
    this.shape = radii
    this.shapeAt = now
  }

  private shapeAtTime(now: number): number[] | null {
    const to = this.shape
    const from = this.shapePrev

    if (!to || !from) {
      return to
    }

    const k = (now - this.shapeAt) / BotEngine.SHAPE_MORPH

    if (k >= 1) {
      return to
    }

    const t = easings.easeOutQuint(clamp(k))

    return to.map((r, i) => lerp(from[i] ?? r, r, t))
  }

  /**
   * Blend toward a gaze target starting at `now` seconds. Pass `null` to restore natural gaze.
   * The optional `morph` duration is in seconds and defaults to `BotEngine.LOOK_MORPH`. Use zero to snap.
   */
  setLook(look: Look | null, now: number, morph = BotEngine.LOOK_MORPH) {
    if (
      look &&
      !Number.isFinite(look.yaw + look.pitch + look.mix + look.spin + look.wander + (look.blink ?? 1))
    ) {
      return
    }

    this.lookPrev = this.lookAtTime(now)
    this.look = look ?? NO_LOOK
    this.lookAt = now
    this.lookMorph = morph
  }

  private lookAtTime(now: number): Look {
    if (this.lookMorph <= 0) {
      return this.look
    }

    const k = (now - this.lookAt) / this.lookMorph

    if (k >= 1) {
      return this.look
    }

    return lerpLook(this.lookPrev, this.look, easings.easeOutQuint(clamp(k)))
  }

  private posed(def: StateDef, t: number, shape: number[] | null, expr: BotExpression | null): Pose {
    let pose = def.pose(t)

    if (def.baseBody && shape) {
      pose = {
        ...pose,
        sil: {
          ...pose.sil,
          radii: shape,
        },
      }
    }

    if (def.baseFace && expr) {
      pose = {
        ...pose,
        gaze: expr.gaze,
        split: expr.split,
        eyes: expr.eyes,
      }
    }

    return pose
  }

  // Blend eye offsets over both shape and expression changes to keep the eyes inside the body.
  private offsetAtTime(now: number, state: StateId): { x: number; y: number } {
    function interpolateOffset(
      startTime: number,
      duration: number,
      a: { x: number; y: number },
      b: { x: number; y: number },
    ) {
      if (a === b) {
        return b
      }

      const k = (now - startTime) / duration

      if (k >= 1) {
        return b
      }

      const t = easings.easeOutQuint(clamp(k))

      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
    }

    const startValue = (radii: number[] | null) => {
      if (!this.expressionStart) {
        return eyeOffset(radii, state, this.exprPrev?.id ?? null)
      }

      let x = 0
      let y = 0

      for (const { id, weight } of this.expressionStart) {
        const d = eyeOffset(radii, state, id)
        x += d.x * weight
        y += d.y * weight
      }

      return { x, y }
    }

    const forShape = (radii: number[] | null) => {
      const endValue = eyeOffset(radii, state, this.expr?.id ?? null)

      if (now - this.exprAt >= BotEngine.SHAPE_MORPH) {
        return endValue
      }

      return interpolateOffset(this.exprAt, BotEngine.SHAPE_MORPH, startValue(radii), endValue)
    }

    return interpolateOffset(
      this.shapeAt,
      BotEngine.SHAPE_MORPH,
      forShape(this.shapePrev),
      forShape(this.shape),
    )
  }

  /** Current target state, including during a transition. */
  get state(): StateId {
    return this.cur
  }

  /**
   * Check whether state, shape and expression transitions and blinks have settled at `now` seconds.
   * Gaze and custom layer animations can still be running.
   */
  quiet(now: number): boolean {
    const morph = STATE_BY_ID.get(this.cur)!.morph

    if (now - this.tCur < morph) {
      return false
    }

    if (now - this.shapeAt < BotEngine.SHAPE_MORPH || now - this.exprAt < BotEngine.SHAPE_MORPH) {
      return false
    }

    if (now - this.blinkAt < FORCED_BLINK) {
      return false
    }

    return this.lookAtTime(now).blink === 0 || liveliness(now).lid >= 1
  }

  /** Restart the given state at `now` seconds without blending from the previous pose. */
  reset(id: StateId, now: number) {
    this.cur = id
    this.prev = null
    this.frozenStart = null
    this.frozenOffset = null
    this.tCur = now
    this.tPrev = now
    this.posePhase = 0
    this.previousPosePhase = 0
    this.blinkAt = -10
  }

  private origin(now: number, shape: number[] | null, expr: BotExpression | null): Pose | null {
    if (this.frozenStart) {
      return this.frozenStart
    }

    if (!this.prev) {
      return null
    }

    const prevDef = STATE_BY_ID.get(this.prev)!

    return this.posed(prevDef, Math.max(0, now - this.tPrev + this.previousPosePhase), shape, expr)
  }

  private blendedPose(now: number): Pose {
    const def = STATE_BY_ID.get(this.cur)!
    const shape = this.shapeAtTime(now)
    const expr = this.exprAtTime(now)
    const pose = this.posed(def, Math.max(0, now - this.tCur + this.posePhase), shape, expr)
    const since = now - this.tCur

    if (since >= def.morph) {
      return pose
    }

    const origin = this.origin(now, shape, expr)

    if (!origin) {
      return pose
    }

    return blendPose(origin, pose, easings.easeOutQuint(clamp(since / def.morph)))
  }

  private blendedOffset(now: number): { x: number; y: number } {
    const def = STATE_BY_ID.get(this.cur)!
    const offset = this.offsetAtTime(now, this.cur)
    const since = now - this.tCur

    if (since >= def.morph || !this.prev) {
      return offset
    }

    const before = this.frozenOffset ?? this.offsetAtTime(now, this.prev)
    const ratio = easings.easeOutQuint(clamp(since / def.morph))

    return { x: lerp(before.x, offset.x, ratio), y: lerp(before.y, offset.y, ratio) }
  }

  /**
   * Transition from the visible pose to a new state. Selecting the current state has no effect.
   *
   * @param id - Target state.
   * @param now - Transition start time in seconds.
   * @param posePhase - Offset into the target pose in seconds. Defaults to zero.
   */
  setState(id: StateId, now: number, posePhase = 0) {
    if (id === this.cur) {
      return
    }

    const morph = STATE_BY_ID.get(this.cur)!.morph
    const interrupted = this.prev !== null && now - this.tCur < morph
    this.frozenStart = interrupted ? this.blendedPose(now) : null
    this.frozenOffset = interrupted ? this.blendedOffset(now) : null
    this.prev = this.cur
    this.tPrev = this.tCur
    this.previousPosePhase = this.posePhase
    this.posePhase = posePhase
    this.cur = id
    this.tCur = now

    if (STATE_BY_ID.get(id)?.blinkIn) {
      this.blinkAt = now
    }
  }

  /** Sample a frame at `now` seconds. Sampling does not advance the clock or change the active state. */
  sample(now: number): BotFrame {
    const R = this.scale
    const def = STATE_BY_ID.get(this.cur)!
    const shape = this.shapeAtTime(now)
    const expr = this.exprAtTime(now)
    let pose = this.posed(def, Math.max(0, now - this.tCur + this.posePhase), shape, expr)
    const offset = this.blendedOffset(now)

    const since = now - this.tCur

    const origin = since < def.morph ? this.origin(now, shape, expr) : null

    if (origin) {
      const ratio = easings.easeOutQuint(clamp(since / def.morph))
      pose = blendPose(origin, pose, ratio)
    }

    const alive = pose.eyeAlpha > 0.01
    const look = this.lookAtTime(now)

    const life = liveliness(now, {
      wander: alive ? look.wander : 0,
      blink: alive,
    })

    const gaze = {
      yaw: lerp(pose.gaze.yaw, look.yaw, look.mix) + life.dYaw - look.spin,
      pitch: lerp(pose.gaze.pitch, look.pitch, look.mix) + life.dPitch,
      roll: pose.gaze.roll + life.dRoll,
    }

    const forced = clamp((now - this.blinkAt) / FORCED_BLINK)
    const forcedLid = forced < 1 ? Math.abs(forced * 2 - 1) : 1
    const closed = Math.min(life.lid, forcedLid)

    const lid = look.blink === undefined || look.blink === 1 ? closed : 1 - (1 - closed) * clamp(look.blink)

    const offX = pose.offX + life.driftX
    const offY = pose.offY + life.driftY

    const sil: Silhouette = {
      ...pose.sil,
      cx: pose.sil.cx + offX,
      cy: pose.sil.cy + offY,
      sy: pose.sil.sy * life.breath,
    }

    const silhouette: Silhouette = { ...sil, radii: sil.radii.slice() }
    let contour: string | undefined

    const tracePath = () => (contour ??= closedPath(toPoints(silhouette, R, this.pts)))

    function bodyRadius(x: number, y: number) {
      return radiusAtAngle(pose.sil.radii, Math.atan2(y, x) - pose.sil.rot)
    }

    const eyes: RenderedEye[] = []

    if (pose.eyeAlpha > 0.01) {
      const poses = eyePoses(gaze, R, pose.split)

      for (let i = 0; i < 2; i++) {
        const e = poses[i]!

        if (e.depth <= 0.02) {
          continue
        }

        const cfg = pose.eyes[i]!
        const fit = bodyRadius(e.x, e.y)

        const phi = ((cfg.tilt ?? 0) * Math.PI) / 180
        const cp = Math.cos(phi)
        const sp = Math.sin(phi)
        const ax = e.a * cp + e.c * sp
        const ay = e.b * cp + e.d * sp
        const cx2 = -e.a * sp + e.c * cp
        const cy2 = -e.b * sp + e.d * cp

        const k = blinkScale(Math.min(lid, cfg.open))

        eyes.push({
          d: capsulePath(cfg.w * R, cfg.h * R),
          w: cfg.w * R,
          h: cfg.h * R,
          matrix: `matrix(${r2(ax)},${r2(ay * k)},${r2(cx2)},${r2(cy2 * k)},${r2(e.x * fit + (offX + offset.x) * R)},${r2(e.y * fit + (offY + offset.y) * R)})`,
          open: k,
          rest: blinkScale(cfg.open),
          alpha: pose.eyeAlpha * clamp(e.depth / 0.12),
        })
      }
    }

    const dots = pose.dots
      .filter((p) => p.opacity > 0.01 && p.r > 0.0005)
      .map((p) => ({
        ...p,
        x: (p.x + offX) * R,
        y: (p.y + offY) * R,
        r: p.r * R,
      }))

    const nFit = pose.notif ? bodyRadius(pose.notif.x, pose.notif.y) : 1
    const nx = pose.notif ? (pose.notif.x * nFit + offX) * R : 0
    const ny = pose.notif ? (pose.notif.y * nFit + offY) * R : 0
    const notif = pose.notif ? { x: nx, y: ny, r: pose.notif.r * R } : null
    const notch = pose.notif ? { x: nx, y: ny, r: pose.notif.notch * R } : null

    return {
      get bodyPath() {
        return tracePath()
      },
      bodyAlpha: pose.bodyAlpha,
      eyes,
      dots,
      dotsBehind: pose.dotsBehind,
      arcs: pose.arcs
        .filter((a) => a.opacity > 0.01)
        .map((a) => arcRender(a.seed, a.t, R, a.id, a.opacity)),
      notif,
      notch,
    }
  }
}

export { BotEngine }
export type { RenderedEye, BotFrame, Look }
