// Median brightness of the neutral body assets.
const GRAY_MIDPOINT = 0.55

const TINT = {
  gamma: 0.6,
  sheen: 0.08,
}

function lin(c: number) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function srgb(c: number) {
  return c <= 0.0031308 ? c * 12.92 : 1.055 * c ** (1 / 2.4) - 0.055
}

function parseHex(hex: string): [number, number, number] {
  const n = Number.parseInt(hex.slice(1), 16)

  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

/**
 * Build a color lookup table for a grayscale plush texture.
 * Midtones approximate the requested color. The optional second argument sets both
 * `gamma` (shading, default 0.6) and `sheen` (white highlights, default 0.08).
 *
 * @param hex - Target color in `#RRGGBB` format.
 * @returns 256 sRGB colors stored as consecutive red, green and blue bytes.
 * Gray level `g` starts at byte `g * 3`.
 */
function tintRamp(hex: string, { gamma, sheen } = TINT): Uint8ClampedArray {
  const ink = parseHex(hex).map((c) => lin(c / 255))
  const mid = lin(GRAY_MIDPOINT)
  const out = new Uint8ClampedArray(256 * 3)

  for (let g = 0; g < 256; g++) {
    const l = lin(g / 255)
    const k = (l / mid) ** gamma
    const highlight = sheen * Math.max(0, (g / 255 - GRAY_MIDPOINT) / (1 - GRAY_MIDPOINT)) ** 2

    for (let c = 0; c < 3; c++) {
      const v = Math.min(1, ink[c]! * k)
      out[g * 3 + c] = Math.round(srgb(v + (1 - v) * highlight) * 255)
    }
  }

  return out
}

export { GRAY_MIDPOINT, TINT, parseHex, tintRamp }
