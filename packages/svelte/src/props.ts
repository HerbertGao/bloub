import type { Component } from 'svelte'
import type { BloubBotRef } from '@meowsora/bloub-core/runtime'
import type { FlatOptions } from '@meowsora/bloub-core/internal/dom'
import type { PlushOptions } from '@meowsora/bloub-plush/internal/dom'

/** Appearance, playback and callbacks for the Svelte flat avatar. */
interface BloubBotProps extends Omit<FlatOptions, 'className'> {
  /** CSS classes applied to the root SVG. */
  class?: string
}

/** Textures, transitions and callbacks for the Svelte plush avatar. */
interface PlushBotProps extends Omit<PlushOptions, 'className'> {
  /** CSS classes applied to the root SVG. */
  class?: string
}

/** Component signature including the controls exposed by bind:this. */
type FlatComponent = Component<BloubBotProps, BloubBotRef, ''>

/** Component signature including the root SVG exposed by bind:this. */
type PlushComponent = Component<PlushBotProps, { readonly svg: SVGSVGElement }, ''>

export type { BloubBotProps, PlushBotProps, FlatComponent, PlushComponent }
