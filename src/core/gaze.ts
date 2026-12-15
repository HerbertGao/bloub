import type { Look } from './engine.js'
import type { ExpressionId } from './expressions.js'
import { clamp, easings } from './math.js'

export const YAW_MAX = 16
export const PITCH_MAX = 13

export const PITCH = 10

export const TURN = 26

export const SPIN = 360

export const TURN_TIME = 1.1

export const MOODS: readonly ExpressionId[] = [
  'surprised',
  'happy',
  'laughing',
  'excited',
  'proud',
  'unimpressed',
]

export type GazeScript = (t: number) => Look

export const SPIN_TIME = 1.5

export const spinLook: GazeScript = (t) => ({
  yaw: 0,
  pitch: 0,
  mix: 0,
  spin: SPIN * (1 - easings.easeInOutCubic(clamp(t / SPIN_TIME))),
  wander: 1,
})

/** nx and ny are pointer offsets in [-1, 1]. turnProgress blends from the pose to the target. */
export interface Aim {
  nx: number
  ny: number
  turnProgress: number
  pointer: boolean
}

export function lookTarget({ nx, ny, turnProgress, pointer }: Aim): Look {
  return {
    yaw: -TURN + nx * YAW_MAX,
    pitch: PITCH - ny * PITCH_MAX,
    mix: turnProgress,
    spin: SPIN * (1 - turnProgress),
    wander: pointer ? 0 : 1,
  }
}
