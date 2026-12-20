import { expect, it } from 'vitest'
import { tintPixels, tintRamp } from './tint'

it('keeps the original ball colors and alpha at every gray level', () => {
  const pixels = new Uint8ClampedArray(256 * 4)
  const ramp = tintRamp('#a074ee')

  for (let g = 0; g < 256; g++) {
    pixels.fill(g, g * 4, g * 4 + 4)
  }

  tintPixels(pixels, '#a074ee', 'ball')

  for (let g = 0; g < 256; g++) {
    expect([...pixels.subarray(g * 4, g * 4 + 4)]).toEqual([...ramp.subarray(g * 3, g * 3 + 3), g])
  }
})

it('deepens fur midtones and only fades the faint edge pixels', () => {
  const alpha = [0, 11, 12, 21, 22, 23, 255]
  const body = new Uint8ClampedArray(alpha.flatMap((a) => [140, 140, 140, a]))
  const ball = body.slice()
  tintPixels(body, '#3b93f0', 'body')
  tintPixels(ball, '#3b93f0', 'ball')

  expect(Array.from(body.filter((_, i) => i % 4 === 3))).toEqual([0, 0, 2, 20, 22, 23, 255])
  expect([...body.subarray(0, 3)]).toEqual(
    Array.from(ball.subarray(0, 3), (c) => Math.round(255 * (c / 255) ** 1.18)),
  )
  expect(body[1]).toBeLessThan(ball[1]!)
})
