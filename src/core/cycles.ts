import { SEQUENCE, STATES, STATE_BY_ID } from './states.js'
import type { StateId } from './states.js'

/** One timed state in a playback cycle. */
interface Block {
  /** State displayed during this block. */
  state: StateId
  /** Length of the block in seconds, including its entry transition. */
  duration: number
}

/** A named, ordered sequence of timed states. */
interface Cycle {
  /** Identifier used to distinguish saved cycles. */
  id: string
  /** Display name, which may be empty. */
  name: string
  /** Playback order. Pass this array to the `cycle` prop of `BloubBot`. */
  blocks: Block[]
}

/** Shortest block in seconds that can contain any built-in state transition. */
const MIN_BLOCK = Math.max(...STATES.map((s) => s.morph))

/** Maximum block duration in seconds used by `clampDuration`. */
const MAX_BLOCK = 10

/** Maximum blocks per cycle when appending or parsing blocks. */
const MAX_BLOCKS = 200

/** Maximum number of entries inspected by `parseCycles`. */
const MAX_CYCLES = 50

/** Duration increment in seconds used when rounding block lengths. */
const STEP = 0.1

// Keep decimal block boundaries stable after wrapping or accumulating frame deltas.
const TIME_EPSILON = 1e-9

const DEFAULT_CYCLE_ID = 'default'

/** Return the minimum block length in seconds, accounting for the selected state. */
function minDurationOf(state: StateId): number {
  return Math.max(MIN_BLOCK, STATE_BY_ID.get(state)?.minDuration ?? MIN_BLOCK)
}

/** Round seconds to the nearest `STEP` and limit the result to the allowed range for the state. */
function clampDuration(state: StateId, seconds: number): number {
  const snapped = Math.round(seconds / STEP) * STEP
  const bounded = Math.min(MAX_BLOCK, Math.max(minDurationOf(state), snapped))

  return Math.round(bounded * 100) / 100
}

/** Create a block with the default duration for the selected state. */
function makeBlock(state: StateId): Block {
  return {
    state,
    duration: clampDuration(state, STATE_BY_ID.get(state)?.duration ?? 2),
  }
}

/** Create a fresh cycle with one block per state in `SEQUENCE`. */
function defaultCycle(): Cycle {
  return {
    name: '',
    id: DEFAULT_CYCLE_ID,
    blocks: SEQUENCE.map(makeBlock),
  }
}

/** Return the combined duration of all blocks in seconds. */
function totalDuration(blocks: Block[]): number {
  return blocks.reduce((sum, b) => sum + b.duration, 0)
}

/**
 * Return the start time of the block at the given zero-based index, in seconds.
 * Pass `blocks.length` to get the total duration.
 */
function offsetOf(blocks: Block[], index: number): number {
  let acc = 0

  for (let i = 0; i < index && i < blocks.length; i++) {
    acc += blocks[i]!.duration
  }

  return acc
}

/**
 * Locate a time in a repeating cycle. Positive and negative times wrap around the cycle.
 *
 * @param blocks - Blocks in playback order.
 * @param t - Seconds from the start of the cycle.
 * @returns The zero-based block index and elapsed seconds within that block.
 * Both values are zero if the cycle is empty or its total duration is nonpositive.
 */
function blockAt(blocks: Block[], t: number): { index: number; elapsed: number } {
  const total = totalDuration(blocks)

  if (!blocks.length || total <= 0) {
    return { index: 0, elapsed: 0 }
  }

  const wrapped = t >= 0 && t < total ? t : ((t % total) + total) % total
  let acc = 0

  for (let i = 0; i < blocks.length; i++) {
    const end = acc + blocks[i]!.duration

    if (wrapped < end - TIME_EPSILON) {
      const elapsed = wrapped - acc

      return { index: i, elapsed: elapsed < TIME_EPSILON ? 0 : elapsed }
    }

    acc = end
  }

  return { index: 0, elapsed: 0 }
}

/** Append a default block to a new array. At `MAX_BLOCKS`, return the original array. */
function blocksWith(blocks: Block[], state: StateId): Block[] {
  if (blocks.length >= MAX_BLOCKS) {
    return blocks
  }

  return [...blocks, makeBlock(state)]
}

/**
 * Move a block in a copy of the array, clamping the destination to the available positions.
 * If the source position contains no block, return the original array.
 */
function moveBlock(blocks: Block[], from: number, to: number): Block[] {
  const next = blocks.slice()
  const [moved] = next.splice(from, 1)

  if (!moved) {
    return blocks
  }

  next.splice(Math.min(Math.max(to, 0), next.length), 0, moved)

  return next
}

/** Return an unused display name, adding a numeric suffix starting at 2 when needed. */
function uniqueName(base: string, cycles: Cycle[]): string {
  const taken = new Set(cycles.map((c) => c.name))

  if (!taken.has(base)) {
    return base
  }

  let n = 2

  while (taken.has(`${base} ${n}`)) {
    n++
  }

  return `${base} ${n}`
}

/** Return the first unused cycle ID in the sequence `c1`, `c2`, `c3` and so on. */
function nextCycleId(cycles: Cycle[]): string {
  const taken = new Set(cycles.map((c) => c.id))
  let n = 1

  while (taken.has(`c${n}`)) {
    n++
  }

  return `c${n}`
}

function parseBlock(raw: unknown): Block | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }

  const { state, duration } = raw as { state?: unknown; duration?: unknown }

  if (typeof state !== 'string' || !SEQUENCE.includes(state as StateId)) {
    return null
  }

  if (typeof duration !== 'number' || !Number.isFinite(duration)) {
    return null
  }

  return {
    state: state as StateId,
    duration: clampDuration(state as StateId, duration),
  }
}

function parseCycle(raw: unknown, seen: Cycle[]): Cycle | null {
  if (typeof raw !== 'object' || raw === null) {
    return null
  }

  const { id, name, blocks } = raw as {
    id?: unknown
    name?: unknown
    blocks?: unknown
  }

  if (typeof id !== 'string' || !id) {
    return null
  }

  if (typeof name !== 'string') {
    return null
  }

  if (!Array.isArray(blocks)) {
    return null
  }

  const kept = blocks
    .slice(0, MAX_BLOCKS)
    .map(parseBlock)
    .filter((b): b is Block => b !== null)

  if (!kept.length) {
    return null
  }

  if (seen.some((c) => c.id === id)) {
    return null
  }

  return {
    id,
    name,
    blocks: kept,
  }
}

/**
 * Read a JSON array of saved cycles. Only states in `SEQUENCE` are accepted.
 * Durations are rounded and clamped. Invalid blocks, empty cycles and duplicate IDs are skipped.
 * Missing input, malformed JSON and non-array values return an empty array.
 */
function parseCycles(raw: string | null): Cycle[] {
  if (!raw) {
    return []
  }

  let data: unknown

  try {
    data = JSON.parse(raw)
  } catch {
    return []
  }

  if (!Array.isArray(data)) {
    return []
  }

  const out: Cycle[] = []

  for (const item of data.slice(0, MAX_CYCLES)) {
    const cycle = parseCycle(item, out)

    if (cycle) {
      out.push(cycle)
    }
  }

  return out
}

export {
  TIME_EPSILON,
  MIN_BLOCK,
  MAX_BLOCK,
  MAX_BLOCKS,
  MAX_CYCLES,
  STEP,
  minDurationOf,
  clampDuration,
  makeBlock,
  defaultCycle,
  totalDuration,
  offsetOf,
  blockAt,
  blocksWith,
  moveBlock,
  uniqueName,
  nextCycleId,
  parseCycles,
}
export type { Block, Cycle }
