import { describe, expect, it } from 'vitest'
import { TAU } from './math'
import { PROFILE_SAMPLES } from './profiles'
import { radiusAtAngle, silhouette } from './contour'
import { SHAPES } from './shapes'

const TRIANGLE = silhouette('triangle').radii

describe('radiusAtAngle', () => {
  it('samples the radial profile', () => {
    const seen = new Set(Array.from({ length: 16 }, (_, i) => radiusAtAngle(TRIANGLE, (i / 16) * TAU)))
    expect(seen.size).toBeGreaterThan(8)
  })

  it('wraps negative angles', () => {
    expect(radiusAtAngle(TRIANGLE, -0.1)).toBeCloseTo(radiusAtAngle(TRIANGLE, TAU - 0.1), 12)
    expect(radiusAtAngle(TRIANGLE, -1)).toBeCloseTo(radiusAtAngle(TRIANGLE, TAU - 1), 12)
  })

  it('wraps multiple full turns in either direction', () => {
    for (const base of [-30, -12.5, 7.3]) {
      for (const turns of [-3, -1, 1, 5]) {
        expect(radiusAtAngle(TRIANGLE, base), `base=${base} turns=${turns}`).toBeCloseTo(
          radiusAtAngle(TRIANGLE, base + turns * TAU),
          10,
        )
      }
    }
  })

  it('is continuous across zero', () => {
    expect(radiusAtAngle(TRIANGLE, -1e-9)).toBeCloseTo(radiusAtAngle(TRIANGLE, 1e-9), 8)

    expect(radiusAtAngle(TRIANGLE, 0)).toBeCloseTo(TRIANGLE[0]!, 12)
  })
})

describe('shape profiles', () => {
  it('use identical sampling and finite positive radii', () => {
    for (const bodyShape of SHAPES) {
      expect(bodyShape.radii, bodyShape.id).toHaveLength(PROFILE_SAMPLES)

      for (const [i, r] of bodyShape.radii.entries()) {
        expect(Number.isFinite(r), `${bodyShape.id}[${i}] = ${r}`).toBe(true)
        expect(r, `${bodyShape.id}[${i}]`).toBeGreaterThan(0)
      }
    }
  })

  it('stay within the engine bounds', () => {
    for (const bodyShape of SHAPES) {
      const min = Math.min(...bodyShape.radii)
      const max = Math.max(...bodyShape.radii)
      expect(min, `${bodyShape.id} min`).toBeGreaterThan(0.3)
      expect(max, `${bodyShape.id} max`).toBeLessThan(1.6)
    }
  })
})
