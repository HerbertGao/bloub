import type { BotExpression, ExpressionId } from '../core/expressions.js'
import { SHAPES, type ShapeId } from '../core/shapes.js'
import type { EyeCfg } from '../core/states.js'

export type PlushCharacterId = 'nexo' | 'vita' | 'cloe' | 'malu' | 'yoshi' | 'fred'

export type PlushShapeId = ShapeId
export const PLUSH_SHAPES: readonly PlushShapeId[] = SHAPES.map(({ id }) => id)

export type PlushState = 'idle' | 'wink' | 'wide' | 'thinking' | 'notify' | 'asleep' | 'failed'
export const PLUSH_STATES: readonly PlushState[] = [
  'idle',
  'wink',
  'wide',
  'thinking',
  'notify',
  'asleep',
  'failed',
]

export interface PlushPad {
  file: string
  images: { x: string; y: string }
  shortSide: number
  kw: number
  kh: number
  dx: number
  dy: number
}

export interface PlushCharacter {
  id: PlushCharacterId
  shape: ShapeId
  ink: string
  body: string
  pads: [PlushPad, PlushPad]
  face: BotExpression
}

const eyeConfig = (w: number, h: number, tilt = 0): EyeCfg => ({ w, h, tilt, open: 1 })

type PadMetrics = [number, number, number, number]

/** Each eye bitmap has a measured width, height and two offsets in radius units. */
const PAD_METRICS: Record<PlushCharacterId, [PadMetrics, PadMetrics]> = {
  nexo: [
    [0.8463031722054379, 1.1432813538461537, 0.035, -0.065],
    [0.8463031722054379, 1.1432813538461537, -0.015, -0.058],
  ],
  vita: [
    [1.1065201648485468, 1.3715440577454037, 0.034055756216271146, -0.05281578999623958],
    [0.9879326262863181, 0.704834060505008, -0.026029860323685244, -0.05510519721699535],
  ],
  cloe: [
    [0.7330933320692096, 0.5707016106480031, 0.024552162164021694, -0.038398427223289566],
    [0.7626944185432071, 0.5431152830931956, -0.041541687753233185, -0.03950575553898529],
  ],
  malu: [
    [1.0586630508735577, 1.201687371851717, 0.009231984564124829, -0.0044476764477897265],
    [0.8266234890168364, 0.8621901641452211, -0.026116871314858032, 0.0003016649469345866],
  ],
  yoshi: [
    [0.8527194256418902, 0.7757119056093287, 0.03916727618687797, 0.007869041986432974],
    [0.8797267768823489, 0.7829079218623657, -0.028381687537700435, 0.012892774756514975],
  ],
  fred: [
    [1.7586780224155572, 1.667393362265376, 0.039353114938410254, -0.035566855454058126],
    [1.8556643796915675, 1.6423739844251715, -0.055407781997306026, -0.03778285688705488],
  ],
}

const pad = (id: string, i: number, eye: EyeCfg, [w, h, dx, dy]: PadMetrics): PlushPad => {
  const shortSide = Math.min(eye.w, eye.h)

  const dw = eye.w > eye.h ? eye.w - shortSide : 0
  const dh = eye.h > eye.w ? eye.h - shortSide : 0
  const name = `${id}-eye${i}`
  return {
    file: `${name}-x.webp`,
    images: { x: `${name}-x.webp`, y: `${name}-y.webp` },
    shortSide,
    kw: (w - dw) / shortSide,
    kh: (h - dh) / shortSide,
    dx,
    dy,
  }
}

function createCharacter(
  id: PlushCharacterId,
  shape: ShapeId,
  ink: string,
  split: number,
  eyes: [EyeCfg, EyeCfg],
  yaw: number,
  pitch: number,
  roll = 0,
): PlushCharacter {
  const [p0, p1] = PAD_METRICS[id]
  return {
    id,
    shape,
    ink,
    body: `${id}-body.webp`,
    pads: [pad(id, 0, eyes[0], p0), pad(id, 1, eyes[1], p1)],
    face: { id: `plush-${id}` as ExpressionId, gaze: { yaw, pitch, roll }, split, eyes },
  }
}

export const PLUSH_CHARACTERS: readonly PlushCharacter[] = [
  createCharacter(
    'nexo',
    'squircle',
    '#e45206',
    16,
    [eyeConfig(0.205, 0.43, -28), eyeConfig(0.205, 0.43, 35)],
    1,
    -7,
    -1,
  ),
  createCharacter(
    'vita',
    'hexagon',
    '#22c377',
    17,
    [eyeConfig(0.27, 0.51, 3), eyeConfig(0.49, 0.13, -4)],
    -4,
    5,
    8,
  ),
  createCharacter(
    'cloe',
    'triangle',
    '#df2986',
    20,
    [eyeConfig(0.33, 0.12, 28), eyeConfig(0.34, 0.11, -26)],
    3,
    16,
  ),
  createCharacter(
    'malu',
    'circle',
    '#9a55ef',
    15,
    [eyeConfig(0.23, 0.42, -3), eyeConfig(0.19, 0.18)],
    9,
    4,
    -8,
  ),
  createCharacter(
    'yoshi',
    'capsule',
    '#e94741',
    18,
    [eyeConfig(0.3, 0.16, 17), eyeConfig(0.31, 0.15, -18)],
    11,
    20,
    2,
  ),
  createCharacter('fred', 'hexagon', '#efb428', 21, [eyeConfig(0.46, 0.5), eyeConfig(0.48, 0.5)], 7, -3),
]

export const PLUSH_CHARACTER_BY_ID = new Map(PLUSH_CHARACTERS.map((c) => [c.id, c]))

/** The generic eye uses the upright circular pad with the character offsets removed. */
const FRED = PLUSH_CHARACTER_BY_ID.get('fred')!
export const GENERIC_PAD: PlushPad = { ...FRED.pads[0], dx: 0, dy: 0 }

export const shapeBody = (shape: PlushShapeId) => `shape-${shape}.webp`
export const BALL = 'ball.webp'
