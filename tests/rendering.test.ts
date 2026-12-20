import { Window } from 'happy-dom'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createComponent } from 'solid-js'
import { renderToString as renderSolid } from '@solidjs/web'
import { render as renderSvelte } from 'svelte/server'
import { h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { expect, it } from 'vitest'
import { BloubBot } from '@meowsora/bloub'
import { PlushBot } from '@meowsora/bloub/plush'
import { BloubBot as ReactFlat, POSES, STATES } from '@meowsora/bloub-react'
import { PLUSH_STATES, PlushBot as ReactPlush } from '@meowsora/bloub-react/plush'
import { BloubBot as VueFlat } from '@meowsora/bloub-vue'
import { PlushBot as VuePlush } from '@meowsora/bloub-vue/plush'

import { BloubBot as SolidFlat } from '@meowsora/bloub-solid'
import { PlushBot as SolidPlush } from '@meowsora/bloub-solid/plush'
import { BloubBot as SvelteFlat } from '@meowsora/bloub-svelte'
import { PlushBot as SveltePlush } from '@meowsora/bloub-svelte/plush'

const { document } = new Window()

// Ignore framework-specific ID prefixes and insignificant CSS serialization differences.
function geometry(markup: string) {
  const host = document.createElement('div')
  host.innerHTML = markup
  const ids = Array.from(host.querySelectorAll('[id]'), (node) => node.id)

  return Array.from(host.querySelectorAll('svg, svg *'), (node) => {
    const attributes: Record<string, string> = {}

    for (const attribute of node.attributes) {
      const { name } = attribute
      const value = attribute.value ?? ''
      if (name === '_hk') {
        continue
      }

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
  const reference = geometry(BloubBot.renderToString(props))
  expect(geometry(renderToStaticMarkup(createElement(ReactFlat, props)))).toEqual(reference)
  expect(geometry(await renderToString(h(VueFlat, props)))).toEqual(reference)
  expect(geometry(renderSolid(() => createComponent(SolidFlat, props)))).toEqual(reference)
  expect(geometry(renderSvelte(SvelteFlat, { props }).body)).toEqual(reference)
})

it.each(PLUSH_STATES)('renders matching plush SVG geometry for %s', async (state) => {
  const props = { state, frozenAt: 1.44, character: 'nexo', assetBase: '/avatars/' } as const
  const reference = geometry(PlushBot.renderToString(props))
  expect(geometry(renderToStaticMarkup(createElement(ReactPlush, props)))).toEqual(reference)
  expect(geometry(await renderToString(h(VuePlush, props)))).toEqual(reference)
  expect(geometry(renderSolid(() => createComponent(SolidPlush, props)))).toEqual(reference)
  expect(geometry(renderSvelte(SveltePlush, { props }).body)).toEqual(reference)
})
