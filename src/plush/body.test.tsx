// @vitest-environment happy-dom
import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { PlushBody } from './body'
import { transitionFrame } from './transition'
import * as warp from './warp'

it('reuses the canvas during Strict Mode replay and releases WebGL on unmount', async () => {
  const dispose = vi.fn()

  const create = vi.spyOn(warp, 'createWarp').mockReturnValue({
    loadBodies: async () => {},
    draw: vi.fn(),
    dispose: dispose,
  })

  const root = createRoot(document.createElement('div'))

  const change = {
    before: { url: 'first.webp', radii: [1] },
    after: { url: 'next.webp', radii: [1.2] },
    startTime: 0,
  }

  try {
    flushSync(() =>
      root.render(
        <StrictMode>
          <svg>
            <PlushBody
              change={change}
              transition="warp"
              clock={() => 0.1}
              frame={transitionFrame('warp', 0.1)}
            />
          </svg>
        </StrictMode>,
      ),
    )
    await Promise.resolve()
    expect(create).toHaveBeenCalledTimes(1)
    expect(dispose).not.toHaveBeenCalled()
  } finally {
    root.unmount()
    create.mockRestore()
  }

  await Promise.resolve()
  expect(dispose).toHaveBeenCalledTimes(1)
})

it.each(['context', 'compile', 'link'])('uses the destination image when warp fails at %s', (stage) => {
  const loseContext = vi.fn()
  const gl = {
    isContextLost: () => false,
    getExtension: () => ({ loseContext }),
    createProgram: vi.fn(),
    createShader: vi.fn(),
    shaderSource: vi.fn(),
    compileShader: vi.fn(),
    attachShader: vi.fn(),
    linkProgram: vi.fn(),
    getShaderParameter: () => stage !== 'compile',
    getProgramParameter: () => false,
    getShaderInfoLog: () => 'compile failure',
    getProgramInfoLog: () => 'link failure',
  }
  const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => {
    if (stage === 'context') {
      throw new Error('unavailable')
    }

    return gl as unknown as WebGL2RenderingContext
  })
  const host = document.createElement('div')
  const root = createRoot(host)
  const change = {
    before: { url: 'first.webp', radii: [1] },
    after: { url: 'next.webp', radii: [1.2] },
    startTime: 0,
  }

  try {
    flushSync(() =>
      root.render(
        <svg>
          <PlushBody
            change={change}
            transition="warp"
            clock={() => 0.1}
            frame={transitionFrame('warp', 0.1)}
          />
        </svg>,
      ),
    )
    expect(host.querySelector('image')?.getAttribute('href')).toBe('next.webp')
    expect(loseContext).toHaveBeenCalledTimes(stage === 'context' ? 0 : 1)
  } finally {
    root.unmount()
    context.mockRestore()
  }
})
