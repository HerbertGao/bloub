import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID } from '../core/expressions.js'
import type { BotExpression, ExpressionId } from '../core/expressions.js'

const NEUTRAL = EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!

// Resolve the expression against the body currently visible during a transition.
function plushExpression(
  character: BotExpression | null,
  expression?: ExpressionId | BotExpression,
): BotExpression {
  if (typeof expression === 'string') {
    return EXPRESSION_BY_ID.get(expression) ?? NEUTRAL
  }

  return expression ?? character ?? NEUTRAL
}

export { NEUTRAL, plushExpression }
