import { writeFileSync } from 'node:fs'
import { BotEngine } from '../dist/core/engine.js'
import { SHAPE_BY_ID } from '../dist/core/shapes.js'

const R = 100
const W = 320
const H = 200
const PAD = 20

function wideFrame(shapeId) {
  const engine = new BotEngine(R, 'wide', SHAPE_BY_ID.get(shapeId).radii)
  const frame = engine.sample(0)
  const eyes = frame.eyes
    .map(
      (eye) =>
        `<ellipse cx="${eye.coefficients[4]}" cy="${eye.coefficients[5]}" rx="${eye.w / 2}" ry="${eye.h / 2}" fill="#111"/>`,
    )
    .join('')

  return `<path d="${frame.bodyPath}" fill="#f4f4f5" stroke="#18181b" stroke-width="3"/>${eyes}`
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <rect width="100%" height="100%" fill="#fafafa"/>
  <text x="${PAD}" y="16" font-family="system-ui,sans-serif" font-size="13" fill="#404040">Wide state — eyes inside polyline outline</text>
  <g transform="translate(20,30) scale(0.9)">
    <text x="0" y="0" font-size="11" fill="#71717a" font-family="system-ui,sans-serif">sparkle</text>
    <g transform="translate(0,8)">${wideFrame('sparkle')}</g>
  </g>
  <g transform="translate(170,30) scale(0.9)">
    <text x="0" y="0" font-size="11" fill="#71717a" font-family="system-ui,sans-serif">star</text>
    <g transform="translate(0,8)">${wideFrame('star')}</g>
  </g>
</svg>`

writeFileSync('/opt/cursor/artifacts/wide-sparkle-star.svg', svg)
console.log('wrote /opt/cursor/artifacts/wide-sparkle-star.svg')
