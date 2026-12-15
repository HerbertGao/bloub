import { BotEngine } from '../core/engine.js'
import { clamp, easings, lerp } from '../core/math.js'
import { STATE_BY_ID } from '../core/states.js'

/** Transition used when the plush body changes. Choose `cut` to switch immediately. */
type PlushTransition = (typeof PLUSH_TRANSITIONS)[number]

interface TransitionFrame {
  body: 'before' | 'after' | 'both'
  blend: number
  sx: number
  sy: number
  switched: boolean
  finished: boolean
}

/** Available transitions for changes to the character, shape or color. */
const PLUSH_TRANSITIONS = ['flip', 'pop', 'warp', 'dissolve', 'cut'] as const

/** Default plush body transition (`flip`). */
const DEFAULT_TRANSITION: PlushTransition = 'flip'

const MORPH = BotEngine.SHAPE_MORPH

// Reuse the measured notification bounce for the pop transition.
const notify = STATE_BY_ID.get('notify')!

function badgeRadius(t: number) {
  return notify.pose(t).notif?.r ?? 0
}

const REST_RADIUS = badgeRadius(10)

function popCurve(t: number) {
  return badgeRadius(t) / REST_RADIUS
}

const POP = (() => {
  for (let ms = 1; ms < 5000; ms++) {
    if (badgeRadius(ms / 1000) === REST_RADIUS && badgeRadius((ms - 1) / 1000) !== REST_RADIUS) {
      return ms / 1000
    }
  }

  return MORPH
})()

const SHRINK_TIME = MORPH / 2

const DURATION: Record<PlushTransition, number> = {
  cut: MORPH,
  warp: MORPH,
  dissolve: MORPH,
  flip: MORPH * 2,
  pop: SHRINK_TIME + POP,
}

const INITIAL_FRAME: TransitionFrame = {
  body: 'before',
  blend: 0,
  sx: 1,
  sy: 1,
  switched: false,
  finished: false,
}

const FINAL_FRAME: TransitionFrame = {
  body: 'after',
  blend: 1,
  sx: 1,
  sy: 1,
  switched: true,
  finished: true,
}

// Switch eyes and body together when the visible side changes.
function transitionFrame(transition: PlushTransition, s: number): TransitionFrame {
  if (s < 0) {
    return INITIAL_FRAME
  }

  const duration = DURATION[transition]

  if (s >= duration) {
    return FINAL_FRAME
  }

  const k = s / duration

  switch (transition) {
    case 'cut':
      return { ...FINAL_FRAME, finished: false }
    case 'warp':
    case 'dissolve':
      return {
        body: 'both',
        blend: easings.easeOutQuint(k),
        sx: 1,
        sy: 1,
        switched: true,
        finished: false,
      }
    case 'flip': {
      const e = easings.easeInOutCubic(k)
      const after = e >= 0.5

      return {
        body: after ? 'after' : 'before',
        blend: after ? 1 : 0,
        sx: Math.abs(Math.cos(Math.PI * e)),
        sy: 1,
        switched: after,
        finished: false,
      }
    }
    case 'pop': {
      if (s < SHRINK_TIME) {
        const e = 1 - easings.easeInOutCubic(s / SHRINK_TIME)

        return {
          body: 'before',
          blend: 0,
          sx: e,
          sy: e,
          switched: false,
          finished: false,
        }
      }

      const t = s - SHRINK_TIME

      const e = easings.easeOutQuint(clamp(t / POP)) * popCurve(t)

      return {
        body: 'after',
        blend: 1,
        sx: e,
        sy: e,
        switched: true,
        finished: false,
      }
    }
  }
}

function warpRadii(before: readonly number[], after: readonly number[], s: number): number[] {
  const t = easings.easeOutQuint(clamp(s / MORPH))

  return after.map((r, i) => lerp(before[i] ?? r, r, t))
}

export {
  PLUSH_TRANSITIONS,
  DEFAULT_TRANSITION,
  popCurve,
  POP,
  SHRINK_TIME,
  DURATION,
  INITIAL_FRAME,
  FINAL_FRAME,
  transitionFrame,
  warpRadii,
}
export type { PlushTransition, TransitionFrame }
