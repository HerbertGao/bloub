import type { FlatComponent } from './props.js'
import Flat from './components/BloubBot.svelte'

/** Animated flat SVG avatar for Svelte 5. */
const BloubBot: FlatComponent = Flat

export { BloubBot }
export {
  BotEngine,
  makeBlock,
  defaultCycle,
  totalDuration,
  offsetOf,
  blockAt,
  STATES,
  POSES,
  SEQUENCE,
  SHAPES,
  DEFAULT_SHAPE,
  COLORS,
  DEFAULT_COLOR,
  inkColor,
  EXPRESSIONS,
  DEFAULT_EXPRESSION,
  blendExpression,
  BODY_RADIUS,
  HALF_VIEWBOX,
  lookTarget,
  spinLook,
  SPIN_TIME,
  TURN_TIME,
} from '@meowsora/bloub-core'

export type {
  RenderedEye,
  BotFrame,
  Look,
  Block,
  Cycle,
  EyeCfg,
  Pose,
  StateId,
  StateDef,
  ShapeId,
  BotShape,
  ColorId,
  BotColor,
  ExpressionId,
  BotExpression,
  GazeScript,
  Aim,
} from '@meowsora/bloub-core'
export type { BloubBotProps } from './props.js'
export type { BloubBotRef, BotLayerContext } from '@meowsora/bloub-core/runtime'
