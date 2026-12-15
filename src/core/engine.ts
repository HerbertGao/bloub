import { arcRender, type ArcRender, type DotRender } from './decor.js'
import { blendExpression, type BotExpression } from './expressions.js'
import { eyeOffset } from './eyeFit.js'
import { blinkScale, eyePoses, liveliness } from './face.js'
import { clamp, easings, lerp, r2 } from './math.js'
import {
  blend,
  capsulePath,
  closedPath,
  radiusAtAngle,
  toPoints,
  type Point,
  type Silhouette,
} from './contour.js'
import { STATE_BY_ID, type Pose, type StateDef, type StateId } from './states.js'

export interface RenderedEye {
  d: string
  matrix: string
  alpha: number
  w: number
  h: number
  /** Vertical scale including the current blink. rest is the scale of the expression alone. */
  open: number
  rest: number
}

export interface BotFrame {
  bodyPath: string
  bodyAlpha: number
  eyes: RenderedEye[]
  dots: DotRender[]
  dotsBehind: boolean
  arcs: ArcRender[]
  notif: { x: number; y: number; r: number } | null
  notch: { x: number; y: number; r: number } | null
}

/** Yaw and pitch are absolute degrees. mix controls direction, wander controls automatic gaze drift. */
export interface Look {
  yaw: number
  pitch: number
  mix: number
  spin: number
  wander: number
  blink?: number
}

const FORCED_BLINK = 0.2

const NO_LOOK: Look = { yaw: 0, pitch: 0, mix: 0, spin: 0, wander: 1 }

const lerpLook = (a: Look, b: Look, t: number): Look => ({
  yaw: lerp(a.yaw, b.yaw, t),
  pitch: lerp(a.pitch, b.pitch, t),
  mix: lerp(a.mix, b.mix, t),
  spin: lerp(a.spin, b.spin, t),
  wander: lerp(a.wander, b.wander, t),
  ...(a.blink === undefined && b.blink === undefined ? {} : { blink: lerp(a.blink ?? 1, b.blink ?? 1, t) }),
})

const lerpEye = (a: Pose['eyes'][number], b: Pose['eyes'][number], t: number) => ({
  w: lerp(a.w, b.w, t),
  h: lerp(a.h, b.h, t),
  open: lerp(a.open, b.open, t),
  tilt: lerp(a.tilt ?? 0, b.tilt ?? 0, t),
})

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

/** Apply changes at explicit times in seconds. Sampling the same time twice gives the same frame. */
export class BotEngine {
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

  /** Retain each source weight when an expression changes midway through a blend. */
  private expressionStart: { id: string | null; weight: number }[] | null = null
  private look: Look = NO_LOOK
  private lookPrev: Look = NO_LOOK
  private lookAt = -10

  private lookMorph = 0.24

  static readonly SHAPE_MORPH = 0.45

  static readonly LOOK_MORPH = 0.24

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

  setExpression(expression: BotExpression | null, now = 0) {
    if (expression === this.expr) return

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
    if (!to || !from) return to
    const k = (now - this.exprAt) / BotEngine.SHAPE_MORPH
    if (k >= 1) return to
    return blendExpression(from, to, easings.easeOutQuint(clamp(k)))
  }

  setShape(radii: number[] | null, now = 0) {
    if (radii === this.shape) return
    this.shapePrev = this.shape
    this.shape = radii
    this.shapeAt = now
  }

  private shapeAtTime(now: number): number[] | null {
    const to = this.shape
    const from = this.shapePrev
    if (!to || !from) return to
    const k = (now - this.shapeAt) / BotEngine.SHAPE_MORPH
    if (k >= 1) return to
    const t = easings.easeOutQuint(clamp(k))

    return to.map((r, i) => lerp(from[i] ?? r, r, t))
  }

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
    const k = (now - this.lookAt) / this.lookMorph
    if (k >= 1) return this.look
    return lerpLook(this.lookPrev, this.look, easings.easeOutQuint(clamp(k)))
  }

  private posed(def: StateDef, t: number, shape: number[] | null, expr: BotExpression | null): Pose {
    let pose = def.pose(t)
    if (def.baseBody && shape) {
      pose = { ...pose, sil: { ...pose.sil, radii: shape } }
    }
    if (def.baseFace && expr) {
      pose = { ...pose, gaze: expr.gaze, split: expr.split, eyes: expr.eyes }
    }
    return pose
  }

  /** Blend eye offsets over both shape and expression changes to keep the eyes inside the body. */
  private offsetAtTime(now: number, state: StateId): { x: number; y: number } {
    const interpolateOffset = (
      startTime: number,
      duration: number,
      a: { x: number; y: number },
      b: { x: number; y: number },
    ) => {
      if (a === b) return b
      const k = (now - startTime) / duration
      if (k >= 1) return b
      const t = easings.easeOutQuint(clamp(k))
      return { x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) }
    }

    const startValue = (radii: number[] | null) => {
      if (!this.expressionStart) return eyeOffset(radii, state, this.exprPrev?.id ?? null)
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

      if (now - this.exprAt >= BotEngine.SHAPE_MORPH) return endValue
      return interpolateOffset(this.exprAt, BotEngine.SHAPE_MORPH, startValue(radii), endValue)
    }

    return interpolateOffset(
      this.shapeAt,
      BotEngine.SHAPE_MORPH,
      forShape(this.shapePrev),
      forShape(this.shape),
    )
  }

  get state(): StateId {
    return this.cur
  }

  /** The player may sleep once morphs and forced blinks have settled. */
  quiet(now: number): boolean {
    const morph = STATE_BY_ID.get(this.cur)!.morph
    if (now - this.tCur < morph) return false
    if (now - this.shapeAt < BotEngine.SHAPE_MORPH || now - this.exprAt < BotEngine.SHAPE_MORPH)
      return false
    if (now - this.blinkAt < FORCED_BLINK) return false
    return this.lookAtTime(now).blink === 0 || liveliness(now).lid >= 1
  }

  /** Jump to a clean pose, discarding any transition in progress. */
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
    if (this.frozenStart) return this.frozenStart
    if (!this.prev) return null
    const prevDef = STATE_BY_ID.get(this.prev)!
    return this.posed(prevDef, Math.max(0, now - this.tPrev + this.previousPosePhase), shape, expr)
  }

  private blendedPose(now: number): Pose {
    const def = STATE_BY_ID.get(this.cur)!
    const shape = this.shapeAtTime(now)
    const expr = this.exprAtTime(now)
    const pose = this.posed(def, Math.max(0, now - this.tCur + this.posePhase), shape, expr)
    const since = now - this.tCur
    if (since >= def.morph) return pose
    const origin = this.origin(now, shape, expr)
    if (!origin) return pose
    return blendPose(origin, pose, easings.easeOutQuint(clamp(since / def.morph)))
  }

  private blendedOffset(now: number): { x: number; y: number } {
    const def = STATE_BY_ID.get(this.cur)!
    const offset = this.offsetAtTime(now, this.cur)
    const since = now - this.tCur

    if (since >= def.morph || !this.prev) return offset
    const before = this.frozenOffset ?? this.offsetAtTime(now, this.prev)
    const ratio = easings.easeOutQuint(clamp(since / def.morph))
    return { x: lerp(before.x, offset.x, ratio), y: lerp(before.y, offset.y, ratio) }
  }

  /** An interrupted transition starts at the blended pose currently visible on screen. */
  setState(id: StateId, now: number, posePhase = 0) {
    if (id === this.cur) return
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

    if (STATE_BY_ID.get(id)?.blinkIn) this.blinkAt = now
  }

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
    const life = liveliness(now, { wander: alive ? look.wander : 0, blink: alive })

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

    const bodyRadius = (x: number, y: number) =>
      radiusAtAngle(pose.sil.radii, Math.atan2(y, x) - pose.sil.rot)

    const eyes: RenderedEye[] = []
    if (pose.eyeAlpha > 0.01) {
      const poses = eyePoses(gaze, R, pose.split)
      for (let i = 0; i < 2; i++) {
        const e = poses[i]!
        if (e.depth <= 0.02) continue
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
      .map((p) => ({ ...p, x: (p.x + offX) * R, y: (p.y + offY) * R, r: p.r * R }))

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
