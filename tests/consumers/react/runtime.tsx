import type { ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { BloubBot, BotEngine, defaultCycle } from '@meowsora/bloub-react'
import { PLUSH_CHARACTERS, PlushBot } from '@meowsora/bloub-react/plush'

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
await renderAvatar(<PlushBot shape="ghost" size={20} frozenAt={0} />)

const base = '/nested/images/'
for (const { id, body } of PLUSH_CHARACTERS) {
  await renderAvatar(<PlushBot character={id} frozenAt={1} />)
  const html = await renderAvatar(<PlushBot character={id} size={32} frozenAt={0} assetBase={base} />)
  const urls = Array.from(html.matchAll(/href="([^"]+\.webp)"/g), (match) => match[1])

  if (!urls.includes(base + body) || urls.some((url) => !url.startsWith(base))) {
    throw new Error(`Incorrect hosted URLs for ${id}`)
  }
}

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
