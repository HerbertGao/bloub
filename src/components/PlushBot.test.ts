// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { PlushBot } from './PlushBot'
import { PLUSH_STATES } from '../plush/catalogue'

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
