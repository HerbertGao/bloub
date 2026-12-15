type FrameListener = (ms: number) => void

type Cadence = {
  budget: number
  listeners: Set<FrameListener>
  raf: number
  sleeping: boolean
  last: number
  clock: number
  drawn: number
}

const MIN_SLEEP = 0.012

const WAKE_LEAD = 0.008

const FRAME_EPSILON = 1e-6

// One animation loop per frame rate. Each avatar retains its own clock and phase.
const cadences = new Map<number, Cadence>()

function getCadence(fps: number): Cadence {
  const key = fps > 0 ? fps : 0
  let cadence = cadences.get(key)

  if (!cadence) {
    cadence = {
      budget: key > 0 ? 1 / key : 0,
      listeners: new Set(),
      raf: 0,
      sleeping: false,
      last: 0,
      clock: 0,
      drawn: -Infinity,
    }

    cadences.set(key, cadence)
  }

  return cadence
}

// Wake just before the requested frame so low rates skip unnecessary callbacks.
function scheduleFrame(cadence: Cadence, wait: number) {
  cadence.sleeping = wait > MIN_SLEEP

  cadence.raf = cadence.sleeping
    ? window.setTimeout(() => wake(cadence), (wait - WAKE_LEAD) * 1000)
    : requestAnimationFrame((ms) => tick(cadence, ms))
}

function wake(cadence: Cadence) {
  cadence.sleeping = false
  cadence.raf = requestAnimationFrame((ms) => tick(cadence, ms))
}

function tick(cadence: Cadence, ms: number) {
  const { budget } = cadence
  const dt = cadence.last ? Math.min((ms - cadence.last) / 1000, 0.064 + budget) : 0
  cadence.last = ms
  cadence.clock += dt

  const early = cadence.clock - cadence.drawn < budget - FRAME_EPSILON
  scheduleFrame(cadence, early ? budget - (cadence.clock - cadence.drawn) : budget)

  if (early) {
    return
  }

  cadence.drawn = cadence.clock

  let error: { value: unknown } | null = null

  // New subscriptions should start on the next frame, even during a React commit.
  const listeners = Array.from(cadence.listeners)

  for (const listener of listeners) {
    if (!cadence.listeners.has(listener)) {
      continue
    }

    try {
      listener(ms)
    } catch (value) {
      error ??= { value }
    }
  }

  if (error) {
    throw error.value
  }
}

function stop(cadence: Cadence) {
  if (cadence.sleeping) {
    clearTimeout(cadence.raf)
  } else if (typeof cancelAnimationFrame !== 'undefined') {
    cancelAnimationFrame(cadence.raf)
  }

  cadence.raf = 0
  cadence.sleeping = false
  cadence.last = 0
  cadence.clock = 0
  cadence.drawn = -Infinity
}

function subscribeFrames(fps: number | undefined, callback: FrameListener): () => void {
  const cadence = getCadence(fps ?? 0)
  cadence.listeners.add(callback)

  if (!cadence.raf) {
    cadence.sleeping = false
    cadence.raf = requestAnimationFrame((ms) => tick(cadence, ms))
  }

  return () => {
    if (!cadence.listeners.delete(callback) || cadence.listeners.size) {
      return
    }

    stop(cadence)
  }
}

export { subscribeFrames }
export type { FrameListener }
