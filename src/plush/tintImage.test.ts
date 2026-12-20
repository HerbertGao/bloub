// @vitest-environment happy-dom
import { expect, it, vi } from 'vitest'
import { tinted } from './tintImage'

it('bounds the tint cache while sharing requests and allowing retries', async () => {
  const requests: { onerror(): void }[] = []
  vi.stubGlobal(
    'Image',
    class {
      onerror!: () => void

      set src(_url: string) {
        requests.push(this)
      }
    },
  )

  try {
    const url = 'body.webp'
    const first = tinted(url, '#ABCDEF', 'body')
    expect(tinted(url, '#abcdef', 'body')).toBe(first)
    expect(requests).toHaveLength(1)
    expect(tinted(url, '#abcdef', 'ball')).not.toBe(first)

    for (let i = 0; i < 64; i++) {
      tinted(url, '#' + i.toString(16).padStart(6, '0'), 'body')
    }

    const second = tinted(url, '#abcdef', 'body')
    expect(second).not.toBe(first)

    // An evicted promise can fail after a new request has started for the same tint.
    requests[0]!.onerror()
    await expect(first).rejects.toThrow('body.webp')
    expect(tinted(url, '#abcdef', 'body')).toBe(second)
    requests.at(-1)!.onerror()
    await expect(second).rejects.toThrow('body.webp')
    expect(tinted(url, '#abcdef', 'body')).not.toBe(second)
  } finally {
    vi.unstubAllGlobals()
  }
})
