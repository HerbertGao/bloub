// @vitest-environment happy-dom
import { createElement } from 'react'
import type { ReactElement } from 'react'
import { renderToReadableStream } from 'react-dom/server'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { expect, it } from 'vitest'
import { BloubBot } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'
import { BloubBot as ReactFlat, POSES, STATES } from '@meowsora/bloub-react'
import { PLUSH_STATES, PlushBot as ReactPlush } from '@meowsora/bloub-react/plush'
import { BloubBot as VueFlat } from '@meowsora/bloub-vue'
import { PlushBot as VuePlush } from '@meowsora/bloub-vue/plush'

async function renderReact(node: ReactElement) {
  return new Response(await renderToReadableStream(node)).text()
}

// Ignore framework-specific ID prefixes and insignificant CSS serialization differences.
function geometry(markup: string) {
  const host = document.createElement('div')
  host.innerHTML = markup
  const ids = Array.from(host.querySelectorAll('[id]'), (node) => node.id)

  return Array.from(host.querySelectorAll('svg, svg *'), (node) => {
    const attributes: Record<string, string> = {}

    for (const { name, value } of node.attributes) {
      if (name === 'id') {
        attributes[name] = String(ids.indexOf(value))
      } else if (name === 'style') {
        attributes[name] = value.replaceAll(/\s|;$/g, '')
      } else if (value.startsWith('url(#')) {
        const index = ids.indexOf(value.slice(5, -1))
        expect(index).toBeGreaterThanOrEqual(0)
        attributes[name] = String(index)
      } else {
        attributes[name] = value
      }
    }

    return [node.tagName, attributes]
  })
}

it.each(STATES)('renders matching flat SVG geometry for $id', async ({ id }) => {
  const props = { state: id, frozenAt: POSES[id], shape: 'ghost', color: 'purple' } as const
  const react = await renderReact(createElement(ReactFlat, props))
  const vue = await renderToString(h(VueFlat, props))

  const reference = geometry(react)
  expect(geometry(vue)).toEqual(reference)
  expect(geometry(BloubBot.renderToString(props))).toEqual(reference)
})

it.each(PLUSH_STATES)('renders matching plush SVG geometry for %s', async (state) => {
  const props = { state, frozenAt: 1.44, character: 'nexo', assetBase: '/avatars/' } as const
  const react = await renderReact(createElement(ReactPlush, props))
  const vue = await renderToString(h(VuePlush, props))

  const reference = geometry(react)
  expect(geometry(vue)).toEqual(reference)
  expect(geometry(PlushBot.renderToString(props))).toEqual(reference)
})
