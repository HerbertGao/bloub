// @vitest-environment happy-dom
import { StrictMode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import PlushBody from './body'
import { rendu } from './transition'
import * as warp from './warp'

it('reuses the canvas during Strict Mode replay and releases WebGL on unmount', async () => {
  const dispose = vi.fn()
  const create = vi.spyOn(warp, 'creeWarp').mockReturnValue({
    corps: async () => {},
    dessine: vi.fn(),
    detruit: dispose,
  })
  const root = createRoot(document.createElement('div'))
  const passage = {
    avant: { url: 'first.webp', radii: [1] },
    apres: { url: 'next.webp', radii: [1.2] },
    debut: 0,
  }
  try {
    flushSync(() =>
      root.render(
        <StrictMode>
          <svg>
            <PlushBody passage={passage} transition="warp" clock={() => 0.1} rendu={rendu('warp', 0.1)} />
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
