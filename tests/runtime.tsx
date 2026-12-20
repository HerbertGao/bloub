import type { ReactNode } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { BloubBot, BotEngine, defaultCycle } from '@meowsora/bloub'
import { PLUSH_CHARACTERS, PlushBot } from '@meowsora/bloub/plush'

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

for (const character of PLUSH_CHARACTERS) {
  await renderAvatar(<PlushBot character={character.id} frozenAt={1} />)
  const html = await renderAvatar(
    <PlushBot character={character.id} size={32} frozenAt={0} assetBase="/nested/images/" />,
  )
  const urls = Array.from(html.matchAll(/href="([^"]+\.webp)"/g), (match) => match[1])

  if (
    !urls.includes(`/nested/images/${character.body}`) ||
    !urls.every((url) => url.startsWith('/nested/images/'))
  ) {
    throw new Error(`Incorrect hosted URLs for ${character.id}`)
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
