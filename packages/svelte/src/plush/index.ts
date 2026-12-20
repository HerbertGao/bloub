import type { PlushComponent } from '../props.js'
import Plush from '../components/PlushBot.svelte'

/** Animated textured SVG avatar for Svelte 5. */
const PlushBot: PlushComponent = Plush

export { PlushBot }
export {
  PLUSH_CHARACTERS,
  PLUSH_SHAPES,
  PLUSH_STATES,
  DEFAULT_TRANSITION,
  PLUSH_TRANSITIONS,
} from '@meowsora/bloub-plush'
export type { PlushBotProps } from '../props.js'
export type {
  PlushCharacter,
  PlushCharacterId,
  PlushShapeId,
  PlushState,
  PlushTransition,
} from '@meowsora/bloub-plush'
