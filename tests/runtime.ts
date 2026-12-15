import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { BloubBot, BotEngine, defaultCycle } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'

const frame = new BotEngine().sample(0)

if (!frame.bodyPath) {
  throw new Error('The installed engine returned an empty frame')
}

const flat = createElement(BloubBot, {
  cycle: defaultCycle().blocks,
  frozenAt: 1,
})

const plush = createElement(PlushBot, {
  character: 'nexo',
  frozenAt: 1,
})

const hosted = createElement(PlushBot, {
  character: 'nexo',
  assetBase: '/images/',
})

const hostedHtml = renderToString(hosted)

for (const html of [renderToString(flat), renderToString(plush), hostedHtml]) {
  if (!html.includes('<svg') || !html.includes('role="img"')) {
    throw new Error('Missing server avatar')
  }

  if (html.includes('file://')) {
    throw new Error('Local file URL in server markup')
  }
}

if (!hostedHtml.includes('/images/nexo-body.webp')) {
  throw new Error('Missing public plush URL')
}
