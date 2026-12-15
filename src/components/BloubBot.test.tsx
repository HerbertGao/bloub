// @vitest-environment happy-dom
import { StrictMode, createRef, useState } from 'react'
import type { ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import { BloubBot } from './BloubBot'
import type { BloubBotRef, BloubBotProps } from './BloubBot'
import { blockAt, defaultCycle, makeBlock } from '../core/cycles'
import type { BotFrame } from '../core/engine'
import { spinLook } from '../core/gaze'
import { BotEngine } from '../core/engine'
import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID } from '../core/expressions'
import type { ExpressionId } from '../core/expressions'
import type { StateId } from '../core/states'
import { BODY_RADIUS } from '../core/geometry'
import { DEFAULT_SHAPE, SHAPE_BY_ID } from '../core/shapes'

function manualClock() {
  let pending: FrameRequestCallback | null = null
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    pending = callback

    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    pending = null
  })

  return {
    get running() {
      return pending !== null
    },

    advance(ms: number) {
      const callback = pending
      pending = null
      flushSync(() => callback?.(ms))
    },
  }
}

function render(node: ReactNode, host: HTMLElement) {
  const root = createRoot(host)
  flushSync(() => root.render(node))

  return () => root.unmount()
}

describe('BloubBot React', () => {
  it('exposes a controller for a frozen frame', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    let bot: BloubBotRef | null | undefined

    const dispose = render(
      <BloubBot
        frozenAt={0}
        ref={(value) => {
          bot = value
        }}
      />,
      host,
    )

    await Promise.resolve()
    expect(host.querySelector('svg')).toBe(bot?.svg)
    expect(host.querySelector('mask path')?.getAttribute('d')).toBeTruthy()

    dispose()
    host.remove()
  })

  it('reports controlled changes and renders an exact time', async () => {
    const host = document.createElement('div')
    const onBlockChange = vi.fn()
    const onStateChange = vi.fn()
    let bot: BloubBotRef | null | undefined

    const dispose = render(
      <BloubBot
        frozenAt={0}
        cycle={defaultCycle().blocks}
        onBlockChange={onBlockChange}
        onStateChange={onStateChange}
        ref={(value) => {
          bot = value
        }}
      />,
      host,
    )

    await Promise.resolve()
    bot!.seek(1)
    expect(onBlockChange).toHaveBeenCalledWith(1)
    bot!.renderAt(3)
    expect(onStateChange).toHaveBeenCalled()

    dispose()
  })

  it.each([60, 30, 24, 15])('draws %i fps with rounded 60 Hz timestamps', async (fps) => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
    })
    const timer = manualClock()
    const onElapsedChange = vi.fn()
    const dispose = render(
      <BloubBot playing fps={fps} onElapsedChange={onElapsedChange} />,
      document.createElement('div'),
    )

    try {
      await Promise.resolve()
      timer.advance(0)
      onElapsedChange.mockClear()

      for (let i = 1; i <= 60; i++) {
        vi.advanceTimersByTime(1000 / 60)
        timer.advance(Math.round((i * 10000) / 60) / 10)
      }

      expect(onElapsedChange).toHaveBeenCalledTimes(fps)
    } finally {
      dispose()
      vi.useRealTimers()
      vi.unstubAllGlobals()
    }
  })

  it('sleeps between low-rate frames', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
    })
    const timer = manualClock()
    const host = document.createElement('div')
    const dispose = render(<BloubBot cycle={defaultCycle().blocks} playing fps={30} />, host)
    await Promise.resolve()

    timer.advance(16)
    timer.advance(32)

    expect(timer.running).toBe(false)
    vi.advanceTimersByTime(30)
    expect(timer.running).toBe(true)

    dispose()
    const uncapped = render(<BloubBot cycle={defaultCycle().blocks} playing />, host)
    await Promise.resolve()
    timer.advance(16)
    timer.advance(32)
    expect(timer.running).toBe(true)

    uncapped()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('shares a single frame request between bots with the same rate', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
    })
    let requests = 0
    let pending: FrameRequestCallback | null = null
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      requests += 1
      pending = callback

      return requests
    })
    vi.stubGlobal('cancelAnimationFrame', () => {
      pending = null
    })

    function advance(ms: number) {
      const callback = pending
      pending = null
      flushSync(() => callback?.(ms))
    }

    const host = document.createElement('div')
    const images: Array<[string, number]> = []
    let time = 0

    const first = render(
      <BloubBot
        cycle={defaultCycle().blocks}
        playing
        fps={30}
        onElapsedChange={() => images.push(['a', time])}
      />,
      host,
    )
    await Promise.resolve()
    time = 16
    advance(16)
    await Promise.resolve()
    const secondHost = document.createElement('div')

    const second = render(
      <BloubBot
        cycle={defaultCycle().blocks}
        playing
        fps={30}
        onElapsedChange={() => images.push(['b', time])}
      />,
      secondHost,
    )
    await Promise.resolve()
    images.length = 0
    const before = requests

    for (let image = 2; image <= 12; image += 1) {
      vi.advanceTimersByTime(16)
      time = image * 16
      advance(time)
      await Promise.resolve()
    }

    function sampleTimes(bot: string) {
      return images.filter(([avatar]) => avatar === bot).map(([, time]) => time)
    }

    expect(sampleTimes('a').length).toBeGreaterThanOrEqual(3)
    expect(sampleTimes('b')).toEqual(sampleTimes('a'))
    expect(requests - before).toBeLessThanOrEqual(11)

    first()
    second()
    expect(pending).toBe(null)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('keeps animation time accurate across slow frames', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout'],
    })
    const timer = manualClock()
    const host = document.createElement('div')
    const onElapsedChange = vi.fn()

    const dispose = render(
      <BloubBot
        cycle={[{ state: 'idle', duration: 100 }]}
        playing
        fps={5}
        onElapsedChange={onElapsedChange}
      />,
      host,
    )
    await Promise.resolve()

    for (let image = 0; image <= 10; image += 1) {
      vi.advanceTimersByTime(200)
      timer.advance(1000 + image * 200)
    }

    const elapsedTime = onElapsedChange.mock.lastCall?.[0] ?? 0
    expect(elapsedTime).toBeGreaterThan(1.7)
    expect(elapsedTime).toBeLessThan(2.1)

    dispose()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('suspends offscreen avatars and resumes them on entry', async () => {
    const timer = manualClock()
    let observed: ((entries: { isIntersecting: boolean }[]) => void) | undefined

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
          observed = callback
        }

        observe() {}

        disconnect() {}
      },
    )

    const host = document.createElement('div')
    const dispose = render(<BloubBot cycle={defaultCycle().blocks} playing />, host)
    await Promise.resolve()
    expect(timer.running).toBe(true)

    observed?.([{ isIntersecting: false }])
    await Promise.resolve()
    expect(timer.running).toBe(false)

    observed?.([{ isIntersecting: true }])
    await Promise.resolve()
    expect(timer.running).toBe(true)

    dispose()
    vi.unstubAllGlobals()
  })

  it('starts at the requested initial phase', async () => {
    manualClock()
    const blocks = defaultCycle().blocks
    const phase = blocks[0]!.duration + 0.4
    const { index, elapsed } = blockAt(blocks, phase)
    const onBlockChange = vi.fn()
    const host = document.createElement('div')

    const dispose = render(
      <BloubBot cycle={blocks} playing initialPhase={phase} onBlockChange={onBlockChange} />,
      host,
    )
    await Promise.resolve()

    const reference = new BotEngine(
      BODY_RADIUS,
      blocks[index]!.state,
      SHAPE_BY_ID.get(DEFAULT_SHAPE)!.radii,
      EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!,
    )
    reference.reset(blocks[index]!.state, phase - elapsed)
    expect(index).toBeGreaterThan(0)
    expect(host.querySelector('mask path')?.getAttribute('d')).toBe(reference.sample(phase).bodyPath)
    expect(onBlockChange).not.toHaveBeenCalled()

    dispose()
    vi.unstubAllGlobals()
  })

  it('finishes transitions before pausing at rest', async () => {
    const timer = manualClock()
    const host = document.createElement('div')
    const root = createRoot(host)
    const cycle = [{ state: 'idle' as const, duration: 100 }]

    function update(paused: boolean, expression: ExpressionId = DEFAULT_EXPRESSION) {
      flushSync(() => root.render(<BloubBot cycle={cycle} paused={paused} expression={expression} />))
    }

    update(false)
    let ms = 1000

    async function images(n: number) {
      for (let i = 0; i < n && timer.running; i++) {
        timer.advance((ms += 16))
        await Promise.resolve()
      }
    }

    await images(30)
    expect(timer.running).toBe(true)

    update(true)
    await Promise.resolve()
    const startTime = ms

    while (timer.running && ms - startTime < 5000) {
      timer.advance((ms += 16))
      await Promise.resolve()
    }

    expect(timer.running).toBe(false)
    const stopTime = host.innerHTML

    update(false)
    await Promise.resolve()
    expect(timer.running).toBe(true)
    timer.advance((ms += 5000))
    await Promise.resolve()
    expect(host.innerHTML).toBe(stopTime)
    await images(10)
    expect(host.innerHTML).not.toBe(stopTime)

    update(true)
    await Promise.resolve()

    while (timer.running) {
      timer.advance((ms += 16))
      await Promise.resolve()
    }

    update(true, 'surprised')
    await Promise.resolve()
    expect(timer.running).toBe(true)
    let draw = 0

    while (timer.running && draw < 400) {
      timer.advance((ms += 16))
      draw++
      await Promise.resolve()
    }

    expect(timer.running).toBe(false)

    expect((draw - 1) * 0.016).toBeGreaterThanOrEqual(BotEngine.SHAPE_MORPH)

    root.unmount()
    vi.unstubAllGlobals()
  })

  it('keeps a controlled seek offset when React echoes the block back', () => {
    const bot = createRef<BloubBotRef>()
    const elapsed = vi.fn()
    const cycle = defaultCycle().blocks

    function Player() {
      const [block, setBlock] = useState(0)
      const [state, setState] = useState(cycle[0]!.state)

      return (
        <BloubBot
          ref={bot}
          cycle={cycle}
          block={block}
          state={state}
          onBlockChange={setBlock}
          onStateChange={setState}
          onElapsedChange={elapsed}
        />
      )
    }

    const dispose = render(<Player />, document.createElement('div'))

    try {
      elapsed.mockClear()
      flushSync(() => bot.current!.seek(2, 0.37))
      expect(elapsed.mock.calls).toEqual([[0.37]])
    } finally {
      dispose()
    }
  })

  it('only observes live avatars and cleans up a Strict Mode remount', () => {
    const clock = manualClock()
    const watched = new Set<Element>()

    vi.stubGlobal(
      'IntersectionObserver',
      class {
        element?: Element

        observe(element: Element) {
          this.element = element
          watched.add(element)
        }

        disconnect() {
          if (this.element) {
            watched.delete(this.element)
          }
        }
      },
    )

    const bot = createRef<BloubBotRef>()
    const root = createRoot(document.createElement('div'))

    function update(frozenAt?: number) {
      flushSync(() =>
        root.render(
          <StrictMode>
            <BloubBot ref={bot} frozenAt={frozenAt} />
          </StrictMode>,
        ),
      )
    }

    try {
      update(1)
      const svg = bot.current!.svg
      expect(watched.size).toBe(0)
      expect(clock.running).toBe(false)
      update()
      expect(watched).toEqual(new Set([svg]))
      expect(clock.running).toBe(true)
      update(2)
      expect(bot.current!.svg).toBe(svg)
      expect(watched.size).toBe(0)
      expect(clock.running).toBe(false)
      update()
    } finally {
      root.unmount()
      vi.unstubAllGlobals()
    }

    expect(watched.size).toBe(0)
    expect(clock.running).toBe(false)
    expect(bot.current).toBeNull()
  })
})

describe('playback and fixed frames', () => {
  function player(initial: BloubBotProps) {
    const timer = manualClock()
    const ref = createRef<BloubBotRef>()
    const root = createRoot(document.createElement('div'))
    let snapshot: BotFrame
    let now = 1000

    function update(props: BloubBotProps) {
      flushSync(() =>
        root.render(
          <BloubBot
            {...props}
            ref={ref}
            layer={({ frame }) => {
              snapshot = frame()
              return null
            }}
          />,
        ),
      )
    }

    update(initial)

    return {
      update,
      timer,
      ref,
      advance(count: number, step = 20) {
        for (let i = 0; i < count; i++) {
          timer.advance((now += step))
        }
      },

      frame() {
        return snapshot
      },

      renderAt(seconds: number) {
        flushSync(() => ref.current!.renderAt(seconds))
        return snapshot
      },

      seek(index: number, offset?: number) {
        flushSync(() => ref.current!.seek(index, offset))
      },

      dispose() {
        root.unmount()
        vi.unstubAllGlobals()
      },
    }
  }

  it('samples a cycle independently of seek history and the live clock', () => {
    const p = player({ playing: true })
    try {
      const direct = p.renderAt(5.02)
      expect(direct.dots).toHaveLength(2)
      p.renderAt(3)
      expect(p.renderAt(5.02)).toEqual(direct)
      p.renderAt(7)
      expect(p.renderAt(5.02)).toEqual(direct)
      p.advance(150)
      expect(p.frame().eyes).toHaveLength(0)
      p.renderAt(1)
      p.advance(1)
      expect(p.frame().dots).toHaveLength(2)
    } finally {
      p.dispose()
    }
  })

  it('uses current props at zero and samples scripts on the first frozen frame', () => {
    const p = player({ frozenAt: 0.75, gaze: spinLook })
    try {
      expect(p.frame().eyes).toHaveLength(0)
      p.update({ frozenAt: 0.75 })
      expect(p.frame().eyes).toHaveLength(2)
      p.update({ frozenAt: 0, state: 'thinking' })
      expect(p.frame()).toEqual(new BotEngine(100, 'thinking').sample(0))
      p.update({ frozenAt: 0, shape: 'triangle', expression: 'happy' })
      expect(p.frame()).toEqual(
        new BotEngine(
          100,
          'idle',
          SHAPE_BY_ID.get('triangle')!.radii,
          EXPRESSION_BY_ID.get('happy')!,
        ).sample(0),
      )
      p.update({})
      p.advance(150)
      p.update({ frozenAt: 1.1, state: 'thinking' })
      expect(p.frame()).toEqual(new BotEngine(100, 'thinking').sample(1.1))
    } finally {
      p.dispose()
    }
  })

  it('starts the cycle when unfreezing and ignores invalid seeks', () => {
    const moved = vi.fn()
    const props = { playing: true, onBlockChange: moved }
    const p = player({ ...props, frozenAt: 0 })
    try {
      p.update(props)
      p.seek(-1)
      p.seek(100)
      p.advance(151)
      expect(moved.mock.calls).toEqual([[1]])
      expect(p.frame().dots).toHaveLength(2)
    } finally {
      p.dispose()
    }
  })

  it('uses the initial and requested elapsed seconds for pose geometry', () => {
    const p = player({ cycle: [makeBlock('burst')], playing: true, elapsed: 1.9 })
    try {
      p.advance(26)
      expect(p.frame().bodyPath).toMatch(/^M(?:99|100)\./)
      p.seek(0, 0.3)
      p.advance(10)
      expect(p.frame().dots).toHaveLength(3)
      expect(p.frame().bodyPath).toMatch(/^M1[67]\./)
    } finally {
      p.dispose()
    }
  })

  it('restarts a repeated state and carries fractional time through block boundaries', () => {
    const moved = vi.fn()
    const p = player({ cycle: [makeBlock('swirl')], playing: true })
    try {
      p.advance(25)
      expect(p.frame().arcs).toHaveLength(3)
      p.advance(65)
      expect(p.frame().arcs).toHaveLength(3)
      p.update({
        cycle: [
          { state: 'idle', duration: 1 },
          { state: 'wink', duration: 1 },
        ],
        playing: true,
        onBlockChange: moved,
      })
      p.advance(1200, 50)
      expect(moved).toHaveBeenCalledTimes(60)
    } finally {
      p.dispose()
    }
  })

  it('counts elapsed time from a first animation frame timestamp of zero', () => {
    const onElapsedChange = vi.fn()
    const p = player({ playing: true, onElapsedChange })
    try {
      p.timer.advance(0)
      p.timer.advance(20)
      expect(onElapsedChange).toHaveBeenLastCalledWith(0.02)
    } finally {
      p.dispose()
    }
  })

  it('starts a standalone animation at its own phase', () => {
    const p = player({ state: 'orbit', initialPhase: 2.5 })
    try {
      expect(p.frame()).toEqual(new BotEngine(100, 'orbit').sample(2.5))
    } finally {
      p.dispose()
    }
  })

  it('switches from a custom cycle to the requested standalone state', () => {
    const p = player({ cycle: [makeBlock('thinking')], playing: true })
    try {
      p.update({ state: 'notify' })
      p.advance(17, 62.5)
      expect(p.frame()).toEqual(new BotEngine(100, 'notify').sample(1))
    } finally {
      p.dispose()
    }
  })

  it('aligns the pose with the block offset when playback starts after a delay', () => {
    const props = { cycle: [makeBlock('burst')], elapsed: 0, onElapsedChange: vi.fn() }
    const p = player(props)
    try {
      p.advance(151)
      p.update({ ...props, playing: true })
      p.advance(25)
      expect(props.onElapsedChange.mock.lastCall?.[0]).toBeCloseTo(0.5)
      expect(p.frame().dots).toHaveLength(3)
    } finally {
      p.dispose()
    }
  })

  it('holds cycle progress during settling and resumes from the same offset', () => {
    const moved = vi.fn()
    const cycle = (['wide', 'notify'] as const).map((state) => ({ state, duration: 0.15 }))
    const props = { playing: true, cycle, onBlockChange: moved }
    const p = player(props)
    try {
      p.advance(6)
      p.update({ ...props, paused: true })
      p.advance(100)
      expect(p.timer.running).toBe(false)
      expect(moved).not.toHaveBeenCalled()
      p.update(props)
      p.advance(3)
      expect(moved).not.toHaveBeenCalled()
      p.advance(1)
      expect(moved).toHaveBeenCalledExactlyOnceWith(1)
    } finally {
      p.dispose()
    }
  })

  it('preserves an in-progress transition when playback toggles', () => {
    const cycle = (['idle', 'thinking'] as const).map((state) => ({ state, duration: 2 }))
    const p = player({ playing: true, cycle })
    try {
      p.advance(103)
      const before = p.frame().eyes[0]!.alpha
      p.update({ playing: false, cycle })
      p.update({ playing: true, cycle })
      p.advance(1, 1)
      expect(p.frame().eyes[0]!.alpha).toBeCloseTo(before, 1)
    } finally {
      p.dispose()
    }
  })

  it('restores the settled paused frame after leaving a frozen preview', () => {
    const props = { paused: true, state: 'thinking' as const }
    const p = player(props)
    try {
      p.advance(80)
      const settled = p.frame()
      p.update({ ...props, frozenAt: 5 })
      expect(p.frame()).not.toEqual(settled)
      p.update(props)
      p.advance(1)
      expect(p.frame()).toEqual(settled)
    } finally {
      p.dispose()
    }
  })

  it.each([true, false])('accepts later state changes after a manual preview (frozen = %s)', (frozen) => {
    const props = { onStateChange: vi.fn(), frozenAt: frozen ? 0 : undefined }
    const p = player({ ...props, state: 'idle' })
    try {
      p.renderAt(3)
      p.advance(30)
      p.update({ ...props, state: 'thinking', frozenAt: frozen ? 1 : undefined })
      p.advance(60)
      expect(p.frame().dots).toHaveLength(2)
    } finally {
      p.dispose()
    }
  })

  it('turns forward into pointer tracking without first spinning backwards', () => {
    const p = player({ follow: true })

    try {
      vi.spyOn(p.ref.current!.svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100))
      const start = p.frame().eyes[0]!.coefficients[4]
      p.advance(3, 1000 / 60)
      expect(p.frame().eyes[0]?.coefficients[4]).toBeGreaterThan(start)

      p.advance(64, 1000 / 60)
      expect(p.frame().eyes).toHaveLength(2)
      expect(p.frame().eyes[0]!.coefficients[4]).toBeLessThan(0)
    } finally {
      p.dispose()
    }
  })

  it('resumes tracking during release without snapping back to the resting pose', () => {
    const p = player({ follow: true })

    try {
      vi.spyOn(p.ref.current!.svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100))
      p.advance(70)
      p.update({ follow: false })
      p.advance(1)
      const x = p.frame().eyes[0]!.coefficients[4]
      p.update({ follow: true })
      p.advance(1)
      expect(Math.abs(p.frame().eyes[0]!.coefficients[4] - x)).toBeLessThan(12)
    } finally {
      p.dispose()
    }
  })

  it('blends from the pointer back to a scripted gaze', () => {
    const gaze = () => ({ yaw: 40, pitch: 0, mix: 1, spin: 0, wander: 0 })
    const p = player({ follow: true, gaze })
    try {
      vi.spyOn(p.ref.current!.svg, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 100))
      window.dispatchEvent(
        new PointerEvent('pointermove', { clientX: -500, clientY: 50, pointerType: 'mouse' }),
      )
      p.advance(100)
      const before = p.frame().eyes[0]!.coefficients[4]
      expect(before).toBeLessThan(0)
      p.update({ gaze })
      p.advance(1)
      expect(Math.abs(p.frame().eyes[0]!.coefficients[4] - before)).toBeLessThan(12)
      p.advance(60)
      expect(p.frame().eyes[0]!.coefficients[4]).toBeGreaterThan(0)
    } finally {
      p.dispose()
    }
  })

  it('keeps intermediate transitions on a tick spanning two boundaries', () => {
    const cycle = (['idle', 'thinking', 'wink'] as const).map((state) => ({
      state,
      duration: state === 'wink' ? 1 : 0.02,
    }))
    const p = player({ cycle, playing: true })
    try {
      p.advance(2, 60)
      const live = p.frame()
      expect(live).toEqual(p.renderAt(0.06))
    } finally {
      p.dispose()
    }
  })

  it('handles a tick spanning several blocks', () => {
    const moved = vi.fn()
    const cycle = (['idle', 'wink', 'wide', 'notify'] as const).map((state) => ({ state, duration: 0.02 }))
    const p = player({ cycle, playing: true, onBlockChange: moved })
    try {
      p.advance(2, 62)
      expect(moved).toHaveBeenLastCalledWith(3)
    } finally {
      p.dispose()
    }
  })
})

it('keeps a manually sampled frame when a controlled parent echoes its state', () => {
  const ref = createRef<BloubBotRef>()
  let time = 0
  let frame: BotFrame | undefined

  function Preview({ at }: { at: number }) {
    const [state, setState] = useState<StateId>('idle')

    return (
      <BloubBot
        ref={ref}
        frozenAt={at}
        state={state}
        onStateChange={setState}
        layer={(ctx) => {
          time = ctx.time()
          frame = ctx.frame()
          return null
        }}
      />
    )
  }

  const root = createRoot(document.createElement('div'))

  try {
    flushSync(() => root.render(<Preview at={0} />))
    flushSync(() => ref.current!.renderAt(3))
    expect(time).toBe(3)
    flushSync(() => root.render(<Preview at={1} />))
    expect(frame).toEqual(new BotEngine(100, 'thinking').sample(1))
  } finally {
    root.unmount()
  }
})
