import { describe, expect, it } from 'vitest'
import { BotEngine } from './engine'
import { EXPRESSIONS, EXPRESSION_BY_ID } from './expressions'
import type { ExpressionId } from './expressions'
import { SHAPE_BY_ID } from './shapes'
import { STATE_BY_ID } from './states'
import { lookTarget, PITCH, SPIN, SPIN_TIME, spinLook, TURN, YAW_MAX } from './gaze'
import type { Aim } from './gaze'

const MOODS: readonly ExpressionId[] = ['surprised', 'happy', 'laughing', 'excited', 'proud', 'unimpressed']

function circle() {
  return SHAPE_BY_ID.get('circle')!.radii
}

function aim(o: Partial<Aim> = {}): Aim {
  return {
    nx: 0,
    ny: 0,
    turnProgress: 1,
    pointer: true,
    ...o,
  }
}

describe('gaze target', () => {
  it('keeps the original pose before turning', () => {
    const target = lookTarget(
      aim({
        turnProgress: 0,
        pointer: false,
      }),
    )

    expect(target.mix).toBe(0)

    expect(target.spin).toBe(SPIN)

    const nu = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get('neutral')!)
    const startTime = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get('neutral')!)
    startTime.setLook(target, 0)
    expect(startTime.sample(1).eyes[0]!.matrix).toBe(nu.sample(1).eyes[0]!.matrix)
  })

  it('turns left towards the pointer area', () => {
    expect(lookTarget(aim()).yaw).toBe(-TURN)
  })

  it('tracks both axes in the expected direction', () => {
    const left = lookTarget(
      aim({
        nx: -1,
      }),
    )

    const right = lookTarget(
      aim({
        nx: 1,
      }),
    )
    expect(right.yaw).toBeGreaterThan(left.yaw)

    expect(
      lookTarget(
        aim({
          ny: -1,
        }),
      ).pitch,
    ).toBeGreaterThan(0)
    expect(
      lookTarget(
        aim({
          ny: 1,
        }),
      ).pitch,
    ).toBeLessThan(0)
  })

  it('blends the spin into the target', () => {
    expect(
      lookTarget(
        aim({
          turnProgress: 0.5,
        }),
      ).spin,
    ).toBe(SPIN / 2)
    expect(
      lookTarget(
        aim({
          turnProgress: 1,
        }),
      ).spin,
    ).toBe(0)
  })
})

describe('visibility of both eyes', () => {
  it('covers all expressions at all four corners', () => {
    for (const e of EXPRESSIONS) {
      for (const nx of [-1, 0, 1]) {
        for (const ny of [-1, 0, 1]) {
          const engineUnderTest = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get(e.id)!)
          engineUnderTest.setLook(
            lookTarget(
              aim({
                nx,
                ny,
              }),
            ),
            0,
          )
          const image = engineUnderTest.sample(1)
          expect(image.eyes, `${e.id} nx=${nx} ny=${ny}`).toHaveLength(2)

          for (const eyeConfig of image.eyes) {
            expect(eyeConfig.alpha, `${e.id} nx=${nx} ny=${ny}`).toBeGreaterThan(0.5)
          }
        }
      }
    }
  })

  it('allows headroom at the tracking limit', () => {
    const engineUnderTest = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get('neutral')!)
    engineUnderTest.setLook(
      {
        yaw: -(TURN + YAW_MAX) - 25,
        pitch: 0,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    expect(engineUnderTest.sample(1).eyes).toHaveLength(2)
  })
})

describe('spin', () => {
  it('passes behind the body before returning to the left', () => {
    function image(turnProgress: number) {
      const engineUnderTest = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get('neutral')!)
      engineUnderTest.setLook(
        lookTarget(
          aim({
            turnProgress,
          }),
        ),
        0,
      )

      return engineUnderTest.sample(1)
    }

    expect(image(0).eyes).toHaveLength(2)

    expect(image(0.5).eyes).toHaveLength(0)
    expect(image(1).eyes).toHaveLength(2)

    const complete = image(1).eyes[0]!.matrix
    const withoutSpin = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get('neutral')!)
    withoutSpin.setLook(
      {
        yaw: -TURN,
        pitch: PITCH,
        mix: 1,
        spin: 0,
        wander: 0,
      },
      0,
    )
    expect(complete).toBe(withoutSpin.sample(1).eyes[0]!.matrix)
  })
})

describe('arrival spin', () => {
  function bot(id: ExpressionId) {
    return new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get(id)!)
  }

  it('releases control back to the pose', () => {
    expect(spinLook(SPIN_TIME).mix).toBe(0)
    expect(spinLook(SPIN_TIME + 5).spin).toBe(0)
  })

  it('settles on every selected expression', () => {
    for (const id of EXPRESSIONS.map((e) => e.id)) {
      const playFrames = bot(id)
      playFrames.setLook(spinLook(SPIN_TIME), 0)
      expect(playFrames.sample(1).eyes[0]!.matrix, id).toBe(bot(id).sample(1).eyes[0]!.matrix)
    }
  })

  it('retains subtle motion', () => {
    expect(spinLook(SPIN_TIME / 2).wander).toBe(1)
  })

  it('leaves the direction to the underlying pose', () => {
    for (const k of [0, 0.25, 0.5, 0.75, 1]) {
      expect(spinLook(k * SPIN_TIME).mix, `turnProgress ${k}`).toBe(0)
    }
  })

  it('starts exactly one turn from the target', () => {
    expect(spinLook(0).spin).toBe(SPIN)
    const startValue = bot('neutral')
    startValue.setLook(spinLook(0), 0)
    expect(startValue.sample(1).eyes[0]!.matrix).toBe(bot('neutral').sample(1).eyes[0]!.matrix)
  })

  it('hides the eyes behind the body mid-turn', () => {
    const midpoint = bot('neutral')
    midpoint.setLook(spinLook(SPIN_TIME / 2), 0)
    expect(midpoint.sample(1).eyes).toHaveLength(0)
  })

  it('keeps a consistent state to avoid a change in roll', () => {
    expect(STATE_BY_ID.get('wink')!.pose(0).gaze.roll).not.toBe(EXPRESSION_BY_ID.get('neutral')!.gaze.roll)
    expect(spinLook(0)).not.toHaveProperty('roll')
  })
})

describe('gaze stability', () => {
  function eyeY(m: BotEngine) {
    return +/matrix\([^,]+,[^,]+,[^,]+,[^,]+,-?[\d.]+,(-?[\d.]+)/.exec(m.sample(1).eyes[0]!.matrix)![1]!
  }

  it('keeps eyes level when changing moods', () => {
    const heights = MOODS.map((id) => {
      const m = new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get(id)!)
      m.setLook(lookTarget(aim()), 0)

      return eyeY(m)
    })

    const gap = Math.max(...heights) - Math.min(...heights)

    expect(gap, `height difference ${gap.toFixed(1)} px`).toBeLessThan(4)
  })

  it('preserves distinct heights without tracking', () => {
    const heights = EXPRESSIONS.map((e) =>
      eyeY(new BotEngine(100, 'idle', circle(), EXPRESSION_BY_ID.get(e.id)!)),
    )
    expect(Math.max(...heights) - Math.min(...heights)).toBeGreaterThan(30)
  })

  it('limits tracking moods to zero roll', () => {
    for (const id of MOODS) {
      expect(EXPRESSION_BY_ID.get(id)!.gaze.roll, id).toBe(0)
    }
  })
})
