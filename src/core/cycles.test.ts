import { describe, expect, it } from 'vitest'
import {
  MAX_BLOCK,
  MAX_BLOCKS,
  MAX_CYCLES,
  MIN_BLOCK,
  blockAt,
  blocksWith,
  clampDuration,
  defaultCycle,
  makeBlock,
  minDurationOf,
  moveBlock,
  nextCycleId,
  offsetOf,
  parseCycles,
  totalDuration,
  uniqueName,
} from './cycles'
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

  it('assigns a unique ID to a new cycle', () => {
    const reference = defaultCycle()

    const firstCycle: Cycle = {
      id: nextCycleId([reference]),
      name: uniqueName('My cycle', [reference]),
      blocks: [],
    }

    const secondCycle: Cycle = {
      id: nextCycleId([reference, firstCycle]),
      name: uniqueName('My cycle', [reference, firstCycle]),
      blocks: [],
    }
    expect(firstCycle.id).not.toBe(reference.id)
    expect(secondCycle.id).not.toBe(firstCycle.id)
    expect(secondCycle.name).not.toBe(firstCycle.name)
  })
})

describe('duration bounds', () => {
  it('respects the minimum transition time', () => {
    expect(clampDuration('idle', 0.1)).toBe(MIN_BLOCK)
    expect(clampDuration('idle', -5)).toBe(MIN_BLOCK)
  })

  it('allows self-contained animations to finish', () => {
    expect(minDurationOf('alert')).toBe(2)
    expect(minDurationOf('burst')).toBe(2.4)
    expect(clampDuration('orbit', 1)).toBe(2.5)

    expect(minDurationOf('idle')).toBe(MIN_BLOCK)
  })

  it('respects each state minimum', () => {
    for (const state of SEQUENCE) {
      expect(clampDuration(state, 0)).toBeGreaterThanOrEqual(minDurationOf(state))
    }
  })

  it('clamps and snaps without floating point drift', () => {
    expect(clampDuration('idle', 999)).toBe(MAX_BLOCK)
    expect(clampDuration('idle', 2.44)).toBe(2.4)
    expect(clampDuration('idle', 2.46)).toBe(2.5)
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

  it('moves a block without mutating the source', () => {
    const blocks = cycle.blocks
    expect(moveBlock(blocks, 0, 2).map((b) => b.state)).toEqual(['wink', 'egg', 'idle'])
    expect(moveBlock(blocks, 2, 0).map((b) => b.state)).toEqual(['egg', 'idle', 'wink'])
    expect(blocks.map((b) => b.state)).toEqual(['idle', 'wink', 'egg'])
  })
})

describe('saved cycles', () => {
  it('handles invalid or empty JSON', () => {
    expect(parseCycles(null)).toEqual([])
    expect(parseCycles('')).toEqual([])
    expect(parseCycles('{invalid json')).toEqual([])
    expect(parseCycles('{"id":"c1"}')).toEqual([])
  })

  it('drops blocks with unknown states', () => {
    const raw =
      '[{"id":"c1","name":"A","blocks":[{"state":"idle","duration":2},' +
      '{"state":"removed","duration":2}]}]'
    expect(parseCycles(raw)[0]!.blocks.map((b) => b.state)).toEqual(['idle'])
  })

  it('clamps out-of-range durations', () => {
    const raw =
      '[{"id":"c1","name":"A","blocks":[{"state":"idle","duration":-4},' +
      '{"state":"egg","duration":9999}]}]'
    expect(parseCycles(raw)[0]!.blocks.map((b) => b.duration)).toEqual([MIN_BLOCK, MAX_BLOCK])
  })

  it('drops cycles with no blocks, a missing name or a duplicate ID', () => {
    expect(parseCycles('[{"id":"c1","name":"A","blocks":[]}]')).toEqual([])
    expect(parseCycles('[{"id":"c1","blocks":[{"state":"idle","duration":2}]}]')).toEqual([])
    const duplicate =
      '[{"id":"c1","name":"A","blocks":[{"state":"idle","duration":2}]},' +
      '{"id":"c1","name":"B","blocks":[{"state":"egg","duration":2}]}]'
    expect(parseCycles(duplicate).map((c) => c.name)).toEqual(['A'])
  })

  it('drops unknown fields', () => {
    const raw =
      '[{"id":"default","name":"My cycle","locked":true,"secret":1,' +
      '"blocks":[{"state":"idle","duration":2,"speed":3}]}]'

    const cycle = parseCycles(raw)[0]!
    expect(Object.keys(cycle).sort()).toEqual(['blocks', 'id', 'name'])
    expect(Object.keys(cycle.blocks[0]!).sort()).toEqual(['duration', 'state'])
  })

  it('limits the number of blocks', () => {
    const blocks = Array.from({ length: 200_000 }, () => ({ state: 'idle', duration: 10 }))
    const raw = JSON.stringify([
      {
        id: 'c1',
        name: 'A',
        blocks: blocks,
      },
    ])
    expect(parseCycles(raw)[0]!.blocks).toHaveLength(MAX_BLOCKS)
  })

  it('allows enough time for the longest transition', () => {
    const longest = Math.max(...STATES.map((s) => s.morph))
    expect(MIN_BLOCK).toBeGreaterThanOrEqual(longest)

    expect(MIN_BLOCK).toBe(longest)
  })

  it('applies the limit when appending a block', () => {
    let blocks = Array.from({ length: MAX_BLOCKS }, () => makeBlock('idle'))
    expect(blocksWith(blocks, 'egg')).toHaveLength(MAX_BLOCKS)

    blocks = blocks.slice(0, MAX_BLOCKS - 1)
    expect(blocksWith(blocks, 'egg')).toHaveLength(MAX_BLOCKS)
  })

  it('limits the number of cycles', () => {
    const raw = JSON.stringify(
      Array.from({ length: 5000 }, (_, i) => ({
        id: `c${i}`,
        name: `A${i}`,
        blocks: [{ state: 'idle', duration: 2 }],
      })),
    )
    expect(parseCycles(raw)).toHaveLength(MAX_CYCLES)
  })

  it('rejects states outside the sequence including swirl', () => {
    const raw =
      '[{"id":"c1","name":"A","blocks":[{"state":"swirl","duration":2},' +
      '{"state":"idle","duration":2}]}]'
    expect(parseCycles(raw)[0]!.blocks.map((b) => b.state)).toEqual(['idle'])

    expect(parseCycles('[{"id":"c1","name":"A","blocks":[{"state":"swirl","duration":2}]}]')).toEqual([])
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
