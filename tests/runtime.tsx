import type { ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { BloubBot, BotEngine, defaultCycle } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'

async function renderAvatar(avatar: ReactNode) {
  const stream = await renderToReadableStream(avatar)
  const html = await new Response(stream).text()

  if (!html.includes('<svg') || !html.includes('role="img"')) {
    throw new Error('Missing server avatar')
  }

  if (html.includes('file://')) {
    throw new Error('Local file URL in server markup')
  }

  return html
}

if (!new BotEngine().sample(0).bodyPath) {
  throw new Error('The installed engine returned an empty frame')
}

await renderAvatar(<BloubBot cycle={defaultCycle().blocks} frozenAt={1} />)
await renderAvatar(<PlushBot character="nexo" frozenAt={1} />)
const flat = await renderAvatar(<BloubBot shape="hexagon" state="notify" />)
const hosted = await renderAvatar(<PlushBot character="nexo" state="notify" assetBase="/images/" />)

for (const html of [flat, hosted]) {
  if (!html.includes('<circle') || /c[xy]="-?\d+\.\d{3}/.test(html)) {
    throw new Error('Expected stable notification coordinates for hydration')
  }
}

if (!hosted.includes('/images/nexo-body.webp')) {
  throw new Error('Missing public plush URL')
}
