// @vitest-environment happy-dom
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { act, createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { PlushBot } from './PlushBot'
import type { PlushBotProps } from './PlushBot'
import { PLUSH_CHARACTERS, PLUSH_STATES } from '../plush/catalogue'
import * as tint from '../plush/tint'

function body(host: HTMLElement) {
  const image = host.querySelector('svg image')
  expect(image, 'body image').toBeTruthy()
  const attrs = ['href', 'x', 'y', 'width', 'height', 'transform', 'opacity'].map((a) =>
    image!.getAttribute(a),
  )

  const group = image!.parentElement!

  return JSON.stringify([attrs, group.getAttribute('opacity'), group.getAttribute('transform')])
}

describe('plush body', () => {
  it('stays still across states, expressions and sample times', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)

    try {
      flushSync(() =>
        root.render(
          createElement(PlushBot, {
            character: 'nexo',
            size: 96,
            frozenAt: 0,
          }),
        ),
      )
      const reference = body(host)
      const measurements: string[] = []

      function eyes() {
        return [...host.querySelectorAll('svg image')]
          .slice(1)
          .map((i) => i.closest('g[transform]')?.outerHTML ?? i.outerHTML)
          .join()
      }

      const eyeFrames = new Set<string>()

      for (const e of [undefined, 'happy', 'unimpressed'] as const) {
        for (const s of PLUSH_STATES) {
          for (const time of [0.05, 0.2, 0.7, 1.9, 3.3]) {
            flushSync(() =>
              root.render(
                createElement(PlushBot, {
                  character: 'nexo',
                  size: 96,
                  state: s,
                  expression: e,
                  frozenAt: time,
                }),
              ),
            )
            measurements.push(`${e} ${s} ${time} ${body(host)}`)
            eyeFrames.add(eyes())
          }
        }
      }

      expect(eyeFrames.size).toBeGreaterThan(10)

      for (const r of measurements) {
        expect(r.slice(r.indexOf(' [') + 1), r.slice(0, r.indexOf(' ['))).toBe(reference)
      }
    } finally {
      root.unmount()
      host.remove()
    }
  })
})

function eyesHidden(host: HTMLElement) {
  const eyePads = [...host.querySelectorAll('svg svg image')]
  expect(eyePads.length, 'eye pads').toBeGreaterThan(0)

  return eyePads.every((i) => i.closest('[visibility="hidden"]') !== null)
}

describe('plush loading', () => {
  it('hides the eyes while the tinted body loads', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    const root = createRoot(host)
    flushSync(() =>
      root.render(
        createElement(PlushBot, {
          shape: 'circle',
          color: '#3b93f0',
          size: 96,
          frozenAt: 0,
        }),
      ),
    )

    try {
      expect(host.querySelector('svg image[width="316"]'), 'body still loading').toBeNull()
      expect(eyesHidden(host)).toBe(true)
    } finally {
      root.unmount()
      host.remove()
    }
  })

  it('shows the eyes once the body is ready', () => {
    const host = document.createElement('div')
    document.body.appendChild(host)

    const root = createRoot(host)
    flushSync(() =>
      root.render(
        createElement(PlushBot, {
          character: 'nexo',
          size: 96,
          frozenAt: 0,
        }),
      ),
    )

    try {
      expect(host.querySelector('svg image[width="316"]'), 'body').toBeTruthy()
      expect(eyesHidden(host)).toBe(false)
    } finally {
      root.unmount()
      host.remove()
    }
  })
})

it('uses the right texture when only the right eye faces the viewer', () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const vita = PLUSH_CHARACTERS.find((character) => character.id === 'vita')!

  try {
    flushSync(() =>
      root.render(
        createElement(PlushBot, {
          character: vita.id,
          expression: {
            ...vita.face,
            gaze: { yaw: -90, pitch: 0, roll: 0 },
          },
          frozenAt: 0,
        }),
      ),
    )
    const eyes = [...host.querySelectorAll('svg svg image')]
    expect(eyes.length).toBeGreaterThan(0)
    expect(eyes.every((eye) => eye.getAttribute('href')?.includes('vita-eye1-x.webp'))).toBe(true)
  } finally {
    root.unmount()
  }
})

it('keeps the eyelid transform finite at grazing angles during a blink', () => {
  const host = document.createElement('div')
  const root = createRoot(host)
  const nexo = PLUSH_CHARACTERS.find((character) => character.id === 'nexo')!

  try {
    for (const pitch of [-79, -78, -77]) {
      flushSync(() =>
        root.render(
          createElement(PlushBot, {
            character: nexo.id,
            expression: {
              ...nexo.face,
              gaze: { yaw: 27, pitch, roll: 0 },
            },
            frozenAt: 1.481,
          }),
        ),
      )
      expect(host.querySelector('mask')).toBeTruthy()
      expect(host.innerHTML).not.toMatch(/Infinity|NaN/)
    }
  } finally {
    root.unmount()
  }
})

function mountPlush() {
  const host = document.createElement('div')
  const root = createRoot(host)
  const images: string[] = []
  let time = 1000
  let pending: FrameRequestCallback | undefined

  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    pending = callback

    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    pending = undefined
  })
  vi.stubGlobal(
    'Image',
    class {
      set src(url: string) {
        images.push(url)
      }
    },
  )
  const load = vi.spyOn(tint, 'tinted').mockImplementation(async (url, hex) => url + hex)

  onTestFinished(() => {
    act(() => root.unmount())
    load.mockRestore()
    vi.unstubAllGlobals()
  })

  async function render(props: PlushBotProps) {
    await act(() =>
      root.render(
        createElement(PlushBot, {
          paused: true,
          assetBase: '/avatars/',
          ...props,
        }),
      ),
    )
  }

  function advance(frames = 80) {
    for (let i = 0; i < frames && pending; i++) {
      const callback = pending
      pending = undefined
      time += 20
      act(() => callback(time))
    }
  }

  return {
    render,
    advance,
    images,
    host,
    load,
    body: () => host.querySelector('image[width="316"]'),
    running: () => pending !== undefined,
  }
}

describe('plush asset changes', () => {
  it('finishes a paused transition with the original effect and accepts another request', async () => {
    const bot = mountPlush()
    await bot.render({ color: 'red' })
    expect(bot.body()).toBeTruthy()
    bot.advance()
    expect(bot.running()).toBe(false)

    await bot.render({
      color: 'purple',
      transition: 'dissolve',
    })
    expect(bot.host.querySelector('feTurbulence')).toBeTruthy()
    bot.advance(8)
    await bot.render({
      color: 'purple',
      transition: 'flip',
    })
    bot.advance()
    expect(bot.running()).toBe(false)
    expect(bot.body()?.parentElement?.getAttribute('transform')).toBeNull()
    expect(bot.body()?.getAttribute('href')).toContain('#8b5cf6')

    await bot.render({ color: 'blue' })
    expect(bot.running()).toBe(true)
    bot.advance()
    expect(bot.body()?.getAttribute('href')).toContain('#3b93f0')
  })

  it('cuts to the new face immediately without restarting the avatar clock', async () => {
    const bot = mountPlush()
    const eyes = () =>
      [...bot.host.querySelectorAll('g[transform*="matrix"]')].map((g) => g.getAttribute('transform'))

    await bot.render({ character: 'vita' })
    bot.advance(11)
    const svg = bot.host.querySelector('svg')
    await bot.render({ character: 'cloe', transition: 'cut' })
    const first = eyes()
    expect(first).toHaveLength(2)
    expect(bot.host.querySelector('svg')).toBe(svg)
    expect(bot.body()?.getAttribute('href')).toContain('cloe-body')
    await bot.render({ character: 'cloe', frozenAt: 0.2 })
    expect(first).toEqual(eyes())
  })

  it('keeps a resting avatar paused through a cut and allows the next flip', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'vita' })
    bot.advance()
    await bot.render({ character: 'cloe', transition: 'cut' })
    expect(bot.running()).toBe(false)

    await bot.render({ character: 'nexo', transition: 'flip' })
    expect(bot.running()).toBe(true)
    expect(bot.body()?.getAttribute('href')).toContain('cloe-body')
    bot.advance()
    expect(bot.body()?.getAttribute('href')).toContain('nexo-body')
    expect(bot.running()).toBe(false)
  })

  it('hides the eyes at zero scale without fetching the pads', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo', eyeScale: 0, frozenAt: 1 })
    expect(bot.images).toEqual([])
    expect(bot.host.querySelectorAll('image')).toHaveLength(1)
    expect(bot.body()).toBeTruthy()
    await bot.render({ character: 'nexo', eyeScale: 1, frozenAt: 1 })
    expect(eyesHidden(bot.host)).toBe(false)
  })

  it('retains the previous body and eyes if a replacement fails, then accepts a new tint', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'nexo' })
    bot.advance()
    bot.load.mockRejectedValueOnce(new Error('image unavailable'))
    await bot.render({
      shape: 'triangle',
      assetBase: '/missing/',
    })
    expect(bot.load).toHaveBeenCalledWith('/missing/shape-triangle.webp', '#0a0a0c')
    bot.advance()
    expect(bot.body()?.getAttribute('href')).toBe('/avatars/nexo-body.webp')
    expect(eyesHidden(bot.host)).toBe(false)
    expect(bot.host.querySelector('svg svg image')?.getAttribute('href')).toMatch(/^\/avatars\/nexo-eye/)

    await bot.render({
      shape: 'ghost',
      transition: 'cut',
    })
    expect(bot.body()?.getAttribute('href')).toContain('shape-ghost')
  })

  it('falls back to the flat silhouette on initial tint failure', async () => {
    const bot = mountPlush()
    bot.load.mockRejectedValueOnce(new Error('no canvas'))
    await bot.render({
      color: 'purple',
      frozenAt: 0,
    })
    expect(bot.host.querySelector('mask path')).toBeTruthy()
    expect(bot.host.querySelector('rect')?.getAttribute('fill')).toBe('#8b5cf6')
  })

  it.each(['image[href$="nexo-body.webp"]', 'svg svg image'])(
    'falls back on %s failure and recovers',
    async (selector) => {
      const bot = mountPlush()
      await bot.render({ character: 'vita' })
      await bot.render({ character: 'nexo', transition: 'dissolve' })
      act(() => {
        bot.body()!.dispatchEvent(new Event('error'))
      })
      expect(bot.body()?.getAttribute('href')).toContain('vita-body')
      const failed = bot.host.querySelector(selector)!
      act(() => {
        failed.dispatchEvent(new Event('error'))
      })
      expect(bot.host.querySelector('mask path')).toBeTruthy()
      expect(bot.host.querySelector('rect')?.getAttribute('fill')).toBe('#e45206')

      await bot.render({ character: 'cloe' })
      bot.advance()
      act(() => {
        failed.dispatchEvent(new Event('error'))
      })
      expect(bot.body()?.getAttribute('href')).toBe('/avatars/cloe-body.webp')
      expect(bot.running()).toBe(false)
    },
  )

  it('keeps the thinking animation when all textures fail', async () => {
    const bot = mountPlush()
    bot.load.mockRejectedValue(new Error('missing textures'))
    await bot.render({ character: 'vita', state: 'thinking', frozenAt: 1 })
    act(() => {
      bot.body()!.dispatchEvent(new Event('error'))
    })
    expect(bot.host.querySelectorAll('circle')).toHaveLength(2)
  })

  it.each([
    ['thinking', 3, '#22c377'],
    ['notify', 1, '#2496e8'],
  ] as const)('keeps %s visible without the ball texture', async (state, count, fill) => {
    const bot = mountPlush()
    bot.load.mockRejectedValueOnce(new Error('missing ball'))
    await bot.render({ character: 'vita', state, frozenAt: 1 })
    expect(bot.host.querySelectorAll(`circle[fill="${fill}"]`)).toHaveLength(count)
  })

  it('shares eye textures and skips hidden decorations and case-only color changes', async () => {
    const bot = mountPlush()
    await bot.render({ color: '#AABBCC' })
    expect(bot.body()).toBeTruthy()
    bot.advance()
    expect(bot.images).toEqual(['/avatars/fred-eye0-x.webp', '/avatars/fred-eye0-y.webp'])
    expect(bot.load).toHaveBeenCalledTimes(1)
    await bot.render({ color: '#aabbcc' })
    expect(bot.load).toHaveBeenCalledTimes(1)
    expect(bot.running()).toBe(false)

    await bot.render({
      color: '#aabbcc',
      state: 'thinking',
    })
    const dots = () => bot.host.querySelectorAll('image[href*="ball.webp"]').length
    expect(bot.load).toHaveBeenCalledTimes(2)
    bot.advance()
    expect(dots()).toBe(3)
    await bot.render({ color: '#aabbcc' })
    bot.advance(2)
    expect(dots()).toBe(3)
    bot.advance()
    expect(dots()).toBe(0)
  })
})

describe('plush freeze recovery', () => {
  it('keeps the settled gaze when leaving a preview', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'vita' })
    bot.advance()
    await bot.render({ character: 'vita', state: 'thinking' })
    bot.advance()
    const eye = () => bot.host.querySelector('g[transform*="matrix"]')?.getAttribute('transform')
    const settled = eye()
    expect(settled).toBeTruthy()
    await bot.render({ character: 'vita', state: 'thinking', frozenAt: 1 })
    await bot.render({ character: 'vita', state: 'thinking' })
    bot.advance(1)
    expect(eye()).toBe(settled)
  })

  it('resumes with the face selected while frozen', async () => {
    const bot = mountPlush()
    await bot.render({ character: 'vita', frozenAt: 0 })
    await bot.render({ character: 'vita', state: 'asleep', frozenAt: 0 })
    const sleep = bot.host.innerHTML
    await bot.render({ character: 'vita', state: 'asleep' })
    bot.advance(1)
    expect(bot.host.innerHTML).toBe(sleep)
  })
})
