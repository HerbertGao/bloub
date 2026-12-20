import {
  DEFAULT_EXPRESSION,
  EXPRESSIONS,
  EXPRESSION_BY_ID,
} from '@meowsora/bloub-core/internal/expressions'
import type { BotExpression, ExpressionId } from '@meowsora/bloub-core/internal/expressions'
import type { EyeCfg } from '@meowsora/bloub-core/internal/states'

const NEUTRAL = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!

function widen(eye: EyeCfg, gain: number): EyeCfg {
  return { ...eye, w: eye.w * (1 + gain), h: eye.h * (1 + gain * 0.33) }
}

// Bloub v0.7.1 (MIT). Share each size across renders so eye offsets stay cached.
function sizesFor(preset: BotExpression) {
  const face = preset === NEUTRAL ? { ...preset, gaze: { yaw: 12, pitch: 9, roll: -9 } } : preset
  const [left, right] = face.eyes
  const narrow = Math.max(left.w, right.w) <= 0.24

  function variant(gain: number): BotExpression {
    return narrow ? { ...face, eyes: [widen(left, gain), widen(right, gain)] } : face
  }

  return { tiny: variant(0.34), small: variant(0.22), medium: variant(0.15), large: face }
}

const faces = new Map(EXPRESSIONS.map((face) => [face.id, sizesFor(face)]))

function plushExpression(
  character: BotExpression | null,
  expression?: ExpressionId | BotExpression | null,
  size?: number,
): BotExpression {
  const requested = expression ?? character ?? DEFAULT_EXPRESSION

  if (typeof requested === 'object') {
    return requested
  }

  if (character) {
    return EXPRESSION_BY_ID.get(requested) ?? NEUTRAL
  }

  const face = faces.get(requested) ?? faces.get(DEFAULT_EXPRESSION)!

  if (size === undefined || size > 70) {
    return face.large
  }

  return size <= 20 ? face.tiny : size <= 32 ? face.small : face.medium
}

export { NEUTRAL, plushExpression }
