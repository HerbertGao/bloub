import { describe, expect, it } from 'vitest'
import { blockAt, defaultCycle, makeBlock, offsetOf, totalDuration } from './cycles'
import type { Cycle } from './cycles'
import { SEQUENCE, STATES, STATE_BY_ID } from './states'

describe('default cycle', () => {
  it('matches the reference sequence', () => {
    expect(defaultCycle().blocks.map((b) => b.state)).toEqual(SEQUENCE)
  })

  it('keeps measured state durations', () => {
    for (const block of defaultCycle().blocks) {
      expect(block.duration).toBe(STATE_BY_ID.get(block.state)!.duration)
    }
  })

  it('creates identical independent cycles', () => {
    expect(defaultCycle()).toEqual(defaultCycle())

    expect(defaultCycle().blocks[0]).not.toBe(defaultCycle().blocks[0])
  })

  it('uses the measured duration even for states outside the default sequence', () => {
    for (const { id, duration, morph, minDuration } of STATES) {
      expect(makeBlock(id)).toEqual({ state: id, duration })
      expect(duration).toBeGreaterThanOrEqual(minDuration ?? morph)
    }
  })
})

describe('playback', () => {
  const cycle: Cycle = {
    id: 'c1',
    name: 'Test',
    blocks: [
      { state: 'idle', duration: 2 },
      { state: 'wink', duration: 1 },
      { state: 'egg', duration: 3 },
    ],
  }

  it('sums block durations', () => {
    expect(totalDuration(cycle.blocks)).toBe(6)
  })

  it('finds the current block and time within it', () => {
    expect(blockAt(cycle.blocks, 0)).toEqual({ index: 0, elapsed: 0 })
    expect(blockAt(cycle.blocks, 1.9)).toEqual({ index: 0, elapsed: 1.9 })

    expect(blockAt(cycle.blocks, 2)).toEqual({ index: 1, elapsed: 0 })
    expect(blockAt(cycle.blocks, 3.5)).toEqual({ index: 2, elapsed: 0.5 })
  })

  it('wraps past the last block', () => {
    expect(blockAt(cycle.blocks, 6)).toEqual({ index: 0, elapsed: 0 })
    expect(blockAt(cycle.blocks, 8)).toEqual({ index: 1, elapsed: 0 })
  })

  it('handles empty cycles', () => {
    expect(blockAt([], 3)).toEqual({ index: 0, elapsed: 0 })
    expect(totalDuration([])).toBe(0)
  })

  it('wraps backwards and skips zero-length blocks', () => {
    expect(blockAt(cycle.blocks, -1)).toEqual({ index: 2, elapsed: 2 })
    expect(blockAt([{ state: 'idle', duration: 0 }, ...cycle.blocks], 0)).toEqual({ index: 1, elapsed: 0 })
    expect(blockAt([{ state: 'idle', duration: 0 }], 2)).toEqual({ index: 0, elapsed: 0 })
  })
})

it('preserves decimal boundaries across a full cycle', () => {
  const cycle = defaultCycle().blocks

  for (let index = 0; index < cycle.length; index++) {
    for (const lap of [-1, 0, 1, 2]) {
      const t = offsetOf(cycle, index) + lap * totalDuration(cycle)
      expect(blockAt(cycle, t)).toEqual({ index, elapsed: 0 })
    }
  }
})
