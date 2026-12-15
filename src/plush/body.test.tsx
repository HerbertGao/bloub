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
