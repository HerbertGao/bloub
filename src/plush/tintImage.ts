import { loadImage } from './image.js'
import { tintRamp } from './tint.js'

// Color pickers can generate many unique data URLs during a single drag.
const MAX_TINTS = 32
const cache = new Map<string, Promise<string>>()

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()

    reader.onload = () =>
      typeof reader.result === 'string'
        ? resolve(reader.result)
        : reject(new Error('plush: unable to read tinted image'))

    reader.onerror = () => reject(reader.error ?? new Error('plush: unable to read tinted image'))
    reader.readAsDataURL(blob)
  })
}

// Cache the async tint once per asset and color. Failed requests can retry.
function tinted(url: string, hex: string): Promise<string> {
  const cacheKey = `${hex.toLowerCase()} ${url}`
  let pending = cache.get(cacheKey)

  if (!pending) {
    pending = loadImage(url).then((img) => {
      const canvas = document.createElement('canvas')
      canvas.width = img.naturalWidth
      canvas.height = img.naturalHeight

      const ctx = canvas.getContext('2d', {
        willReadFrequently: true,
      })!

      ctx.drawImage(img, 0, 0)

      const data = ctx.getImageData(0, 0, canvas.width, canvas.height)
      const ramp = tintRamp(hex)
      const px = data.data

      for (let i = 0; i < px.length; i += 4) {
        const g = px[i]! * 3
        px[i] = ramp[g]!
        px[i + 1] = ramp[g + 1]!
        px[i + 2] = ramp[g + 2]!
      }

      ctx.putImageData(data, 0, 0)

      return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.92)).then(
        (blob) => (blob ? toDataUrl(blob) : canvas.toDataURL()),
      )
    })

    pending.catch(() => {
      if (cache.get(cacheKey) === pending) {
        cache.delete(cacheKey)
      }
    })

    if (cache.size >= MAX_TINTS) {
      cache.delete(cache.keys().next().value!)
    }

    cache.set(cacheKey, pending)
  }

  return pending
}

export { tinted }
