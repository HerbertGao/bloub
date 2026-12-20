import { expect, it } from 'vitest'
import { EXPRESSION_BY_ID } from '../core/expressions'
import { NEUTRAL, plushExpression } from './appearance'
import { PLUSH_CHARACTERS } from './catalogue'

it('keeps the visible character face unless an expression is supplied', () => {
  const custom = { ...NEUTRAL, split: 19 }
  expect(plushExpression(null, custom, 16)).toBe(custom)

  for (const { face } of PLUSH_CHARACTERS) {
    expect(plushExpression(face, undefined, 16)).toBe(face)
    expect(plushExpression(face, 'attentive', 16)).toBe(EXPRESSION_BY_ID.get('attentive'))
    expect(plushExpression(face, custom)).toBe(custom)
  }
})

it('centers the neutral plush gaze without changing the shared expression', () => {
  const face = plushExpression(null)
  expect(face.gaze).toEqual({ yaw: 12, pitch: 9, roll: -9 })
  expect(face.gaze).not.toEqual(NEUTRAL.gaze)
  expect(face.eyes).toBe(NEUTRAL.eyes)
  expect(plushExpression(null, 'neutral', 128)).toBe(face)
  expect(plushExpression(null, NEUTRAL, 16)).toBe(NEUTRAL)
})

it.each([
  [20, 0.34],
  [20.1, 0.22],
  [32, 0.22],
  [32.1, 0.15],
  [70, 0.15],
  [70.1, 0],
])('adjusts narrow eyes at %s CSS pixels without scaling spacing', (size, gain) => {
  const source = EXPRESSION_BY_ID.get('curious')!
  const face = plushExpression(null, 'curious', size)
  expect(face.split).toBe(source.split)
  expect(face.gaze).toBe(source.gaze)

  for (const side of [0, 1] as const) {
    const before = source.eyes[side]
    const after = face.eyes[side]
    expect(after.w).toBeCloseTo(before.w * (1 + gain))
    expect(after.h).toBeCloseTo(before.h * (1 + 0.33 * gain))
    expect(after.tilt).toBe(before.tilt)
    expect(after.open).toBe(before.open)
  }
})

it('shares faces within a size range and skips wide or mixed-width expressions', () => {
  const medium = plushExpression(null, 'attentive', 38)
  expect(plushExpression(null, 'attentive', 24)).not.toBe(medium)
  expect(plushExpression(null, 'attentive', 60)).toBe(medium)
  expect(plushExpression(null, 'surprised', 16)).toBe(EXPRESSION_BY_ID.get('surprised'))
  expect(plushExpression(null, 'confused', 16)).toBe(EXPRESSION_BY_ID.get('confused'))
})
