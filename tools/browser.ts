import assert from 'node:assert/strict'
import type { Browser } from 'playwright-core'
import { preview } from 'vite'

// Exercise the same production builds as the isolated package checks.
async function checkRendering(browser: Browser, root: string, entry: 'flat' | 'plush') {
  const server = await preview({
    root,
    configFile: false,
    preview: {
      host: '127.0.0.1',
      port: 0,
    },
  })
  const page = await browser.newPage()
  const errors: string[] = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('response', (response) => {
    if (response.status() >= 400) {
      errors.push(response.url())
    }
  })

  try {
    page.setDefaultTimeout(5000)
    await page.goto(server.resolvedUrls!.local[0]!)
    const svg = page.locator('#app svg').first()
    await svg.waitFor()
    const initial = await svg.innerHTML()
    await page.waitForFunction((html) => document.querySelector('#app svg')?.innerHTML !== html, initial)

    if (entry === 'plush') {
      await page
        .locator('svg image')
        .first()
        .evaluate(async (image) => {
          const texture = new Image()
          texture.src = image.getAttribute('href')!
          await texture.decode()
        })
    }

    assert.deepEqual(errors, [])
  } finally {
    await page.close()
    await server.close()
  }
}

export { checkRendering }
