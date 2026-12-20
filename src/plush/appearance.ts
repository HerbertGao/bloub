import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID } from '../core/expressions.js'
import type { BotExpression, ExpressionId } from '../core/expressions.js'
import type { EyeCfg } from '../core/states.js'

const NEUTRAL = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!

// The plush neutral gaze and optical sizes follow Bloub v0.7.1 (MIT).
const PLUSH_NEUTRAL: BotExpression = {
  ...NEUTRAL,
  gaze: { yaw: 12, pitch: 9, roll: -9 },
}

const sizes = new WeakMap<BotExpression, Map<number, BotExpression>>()

function widen(eye: EyeCfg, gain: number): EyeCfg {
  return {
    ...eye,
    w: eye.w * (1 + gain),
    h: eye.h * (1 + gain * 0.33),
  }
}

// Preserve object identity within each band so the engine can reuse eye offsets.
function sizedFace(face: BotExpression, size: number): BotExpression {
  const [left, right] = face.eyes

  if (size > 70 || Math.max(left.w, right.w) > 0.24) {
    return face
  }

  const gain = size <= 20 ? 0.34 : size <= 32 ? 0.22 : 0.15
  let variants = sizes.get(face)

  if (!variants) {
    variants = new Map()
    sizes.set(face, variants)
  }

  let variant = variants.get(gain)

  if (!variant) {
    variant = { ...face, eyes: [widen(left, gain), widen(right, gain)] }
    variants.set(gain, variant)
  }

  return variant
}

// Resolve the expression against the body currently visible during a transition.
function plushExpression(
  character: BotExpression | null,
  expression?: ExpressionId | BotExpression,
  size?: number,
): BotExpression {
  if (typeof expression === 'object') {
    return expression
  }

  const preset = EXPRESSION_BY_ID.get(expression ?? DEFAULT_EXPRESSION) ?? NEUTRAL

  if (character) {
    return expression === undefined ? character : preset
  }

  const face = preset === NEUTRAL ? PLUSH_NEUTRAL : preset

  return size === undefined ? face : sizedFace(face, size)
}

export { NEUTRAL, plushExpression }
