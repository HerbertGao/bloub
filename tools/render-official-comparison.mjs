import { writeFileSync } from 'node:fs'
import { SHAPE_BY_ID } from '../dist/core/shapes.js'
import { BotEngine } from '../dist/core/engine.js'
import { EXPRESSION_BY_ID } from '../dist/core/expressions.js'
import { polyPath, toPoints } from '../dist/core/contour.js'
import {
  SPARKLE_RADII,
  STAR_RADII,
  CLOVER_RADII,
  HEART_RADII,
  FLOWER_RADII,
} from '../dist/core/officialSilhouettes.js'

const R = 50
const COLS = 5
const CELL = 140
const PAD = 24
const IDS = ['sparkle', 'clover', 'heart', 'flower', 'star']

const OFFICIAL = {
  sparkle: SPARKLE_RADII,
  clover: CLOVER_RADII,
  heart: HEART_RADII,
  flower: FLOWER_RADII,
  star: STAR_RADII,
}

function officialPath(radii, cx, cy) {
  const sil = { radii, rot: 0, cx: 0, cy: 0, sx: 1, sy: 1 }
  const pts = toPoints(sil, R)
  const d = polyPath(pts)

  return `<g transform="translate(${cx},${cy})"><path d="${d}" fill="none" stroke="#2563eb" stroke-width="2"/></g>`
}

function botGroup(id, cx, cy) {
  const shape = SHAPE_BY_ID.get(id)
  const frame = new BotEngine(100, 'idle', shape.radii, EXPRESSION_BY_ID.get('neutral')).sample(0)
  const eyes = frame.eyes
    .map(
      (eye) =>
        `<ellipse cx="${eye.coefficients[4]}" cy="${eye.coefficients[5]}" rx="${eye.w / 2}" ry="${eye.h / 2}" fill="#111" />`,
    )
    .join('')

  return `<g transform="translate(${cx},${cy}) scale(0.5)"><path d="${frame.bodyPath}" fill="#f4f4f5" stroke="#18181b" stroke-width="3"/>${eyes}</g>`
}

const width = COLS * CELL + PAD * 2
const height = 2 * CELL + PAD * 3 + 24

let svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="100%" height="100%" fill="#fafafa"/>
  <text x="${PAD}" y="${PAD + 6}" font-family="system-ui,sans-serif" font-size="13" fill="#52525b">Flat BloubBot with eyes (neutral)</text>
  <text x="${PAD}" y="${PAD + CELL + 40}" font-family="system-ui,sans-serif" font-size="13" fill="#52525b">Official MIT reference (radial outline)</text>`

for (const [i, id] of IDS.entries()) {
  const cx = PAD + i * CELL + CELL / 2
  const cy1 = PAD + 32 + CELL / 2
  const cy2 = PAD + CELL + 52 + CELL / 2
  svg += botGroup(id, cx, cy1)
  svg += officialPath(
    OFFICIAL[id].map((radius) => radius * 1.02),
    cx,
    cy2,
  )
  svg += `<text x="${cx}" y="${PAD + 22}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="11" fill="#71717a">${id}</text>`
}

svg += '</svg>'

const outSvg = '/opt/cursor/artifacts/official-shapes-comparison.svg'
writeFileSync(outSvg, svg)
console.log('wrote', outSvg)
