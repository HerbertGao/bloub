import { expect, it } from 'vitest'
import { EXPRESSION_BY_ID } from '../core/expressions'
import { NEUTRAL, plushExpression } from './appearance'
import { PLUSH_CHARACTERS } from './catalogue'

it('keeps the visible character face unless an expression is supplied', () => {
  const custom = { ...NEUTRAL, split: 19 }
  expect(plushExpression(null)).toBe(NEUTRAL)

  for (const { face } of PLUSH_CHARACTERS) {
    expect(plushExpression(face)).toBe(face)
    expect(plushExpression(face, 'happy')).toBe(EXPRESSION_BY_ID.get('happy'))
    expect(plushExpression(face, custom)).toBe(custom)
  }
})
