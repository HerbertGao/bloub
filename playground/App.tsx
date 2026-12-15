import { useState } from 'react'
import {
  BloubBot,
  COLORS,
  EXPRESSIONS,
  POSES,
  SEQUENCE,
  SHAPES,
  STATE_BY_ID,
  type ExpressionId,
  type StateId,
} from '../src'
import {
  DEFAULT_TRANSITION,
  PLUSH_CHARACTERS,
  PLUSH_STATES,
  PLUSH_TRANSITIONS,
  PlushBot,
  type PlushCharacterId,
  type PlushShapeId,
  type PlushState,
  type PlushTransition,
} from '../src/plush'
import { colors, expressions, shapeLabels, states, transitions } from './labels'

type Motion = StateId | PlushState
const flatStates: StateId[] = [...SEQUENCE, 'swirl']
const icons = {
  reset: 'M3 4v6h6 M3.8 10A8.5 8.5 0 1 1 5 17',
  moon: 'M20.6 14A9 9 0 0 1 10 3.4 9 9 0 1 0 20.6 14Z',
  sun: 'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5',
  check: 'm5 12 4.5 4.5L19 7',
  pause: 'M8 5v14M16 5v14',
  play: 'M6 4v16l13-8Z',
  arrow: 'm6 9 6 6 6-6',
}
function Icon({ name }: { name: keyof typeof icons }) {
  return (
    <svg
      aria-hidden="true"
      width="17"
      height="17"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === 'pause' ? 3 : 2}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={icons[name]} />
    </svg>
  )
}

export default function App() {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  const [reset, setReset] = useState(0)
  return (
    <div className="app" data-theme={dark ? 'dark' : 'light'}>
      <header>
        <div className="wrap bar">
          <div className="brand">
            <BloubBot
              shape="fantome"
              color="#6954ec"
              expression="curieux"
              state="idle"
              frozenAt={1}
              size={48}
              paper="#ffffff"
            />
            Bloub
          </div>
          <h1>头像预览</h1>
          <button className="reset" onClick={() => setReset(reset + 1)}>
            <Icon name="reset" />
            重置
          </button>
          <button
            className="theme"
            aria-label={dark ? '切换到浅色' : '切换到深色'}
            onClick={() => setDark(!dark)}
          >
            <Icon name={dark ? 'sun' : 'moon'} />
          </button>
        </div>
      </header>
      <Preview key={reset} dark={dark} />
    </div>
  )
}

function Preview({ dark }: { dark: boolean }) {
  const [shape, setShape] = useState<PlushShapeId>('fantome')
  const [expression, setExpression] = useState<ExpressionId>('curieux')
  const [color, setColor] = useState('#8b5cf6')
  const [character, setCharacter] = useState<PlushCharacterId | ''>('')
  const [transition, setTransition] = useState<PlushTransition>(DEFAULT_TRANSITION)
  const [size, setSize] = useState(280)
  const [still, setStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [follow, setFollow] = useState(false)
  const [gallery, setGallery] = useState<'flat' | 'plush'>('flat')
  const [motion, setMotion] = useState<Motion>('idle')
  const [replay, setReplay] = useState(0)
  const flat = STATE_BY_ID.get(motion as StateId)?.id ?? 'idle'
  const plush = PLUSH_STATES.find((state) => state === motion) ?? 'idle'
  const appearance = { shape, color, expression }
  const plushAppearance = character ? { character } : appearance
  const common = { size, follow: follow && !still, fps: 30 }
  const paper = dark ? '#222431' : '#f1f3fe'
  const thumbnail = dark ? '#242530' : '#ffffff'

  function selectMotion(next: Motion) {
    if (motion === next) setReplay((n) => n + 1)
    setMotion(next)
  }

  return (
    <main className="wrap">
      <section className="panel stage" aria-label="头像对比">
        <div className="pair">
          <div className="canvas flat">
            <h2>
              扁平 <span>Flat</span>
            </h2>
            <BloubBot
              key={`flat-${replay}-${still}`}
              {...appearance}
              {...common}
              paper={paper}
              state={flat}
              frozenAt={still ? POSES[flat] : undefined}
              ariaLabel={`扁平头像 · ${states[flat]}`}
            />
            <span className="caption">{states[flat]}</span>
          </div>
          <div className="canvas plush">
            <h2>
              毛绒 <span>Plush</span>
            </h2>
            <label className="character select">
              <select
                aria-label="毛绒角色"
                value={character}
                onChange={(e) => setCharacter(e.target.value as PlushCharacterId | '')}
              >
                <option value="">同款外观</option>
                {PLUSH_CHARACTERS.map(({ id }) => (
                  <option value={id} key={id}>
                    {id[0]!.toUpperCase() + id.slice(1)}
                  </option>
                ))}
              </select>
              <Icon name="arrow" />
            </label>
            <PlushBot
              key={`plush-${replay}-${still}`}
              {...plushAppearance}
              {...common}
              state={plush}
              transition={transition}
              frozenAt={still ? 1 : undefined}
              ariaLabel={`毛绒头像 · ${states[plush]}`}
            />
            <span className="caption">{states[plush]}</span>
          </div>
        </div>
        <div className="toolbar">
          <button className="playback" onClick={() => setStill(!still)}>
            <Icon name={still ? 'play' : 'pause'} />
            {still ? '播放' : '定格'}
          </button>
          <label className="size">
            尺寸
            <input
              type="range"
              min="24"
              max="320"
              step="4"
              value={size}
              onChange={(e) => setSize(e.target.valueAsNumber)}
            />
            <output>{size} px</output>
          </label>
          <label className="follow">
            <input
              type="checkbox"
              role="switch"
              checked={follow && !still}
              disabled={still}
              onChange={(e) => setFollow(e.target.checked)}
            />
            跟随鼠标
          </label>
        </div>
      </section>
      <section className="panel controls" aria-label="头像外观">
        <div>
          <h2>
            形状 <span>{shapeLabels[shape]}</span>
          </h2>
          <div className="shapes">
            {SHAPES.map(({ id }) => (
              <button
                key={id}
                aria-label={shapeLabels[id]}
                title={shapeLabels[id]}
                aria-pressed={id === shape}
                onClick={() => {
                  setShape(id)
                  setCharacter('')
                }}
              >
                <BloubBot
                  size={42}
                  shape={id}
                  frozenAt={1}
                  state="idle"
                  color={id === shape ? '#7555de' : dark ? '#d1d2df' : '#4b4e61'}
                  paper={thumbnail}
                />
              </button>
            ))}
          </div>
        </div>
        <div>
          <h2>
            颜色{' '}
            <label className="hex">
              {color.toUpperCase()}
              <input
                aria-label="自定义颜色"
                type="color"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value)
                  setCharacter('')
                }}
              />
            </label>
          </h2>
          <div className="colors">
            {COLORS.map(({ id, hex }) => (
              <button
                key={id}
                aria-label={colors[id]}
                title={colors[id]}
                aria-pressed={color === hex}
                style={{ background: hex }}
                onClick={() => {
                  setColor(hex)
                  setCharacter('')
                }}
              >
                {color === hex && <Icon name="check" />}
              </button>
            ))}
          </div>
        </div>
        <div className="options">
          <label>
            表情
            <span className="select">
              <select
                value={expression}
                onChange={(e) => {
                  setExpression(e.target.value as ExpressionId)
                  setCharacter('')
                  setMotion('idle')
                }}
              >
                {EXPRESSIONS.map(({ id }) => (
                  <option key={id} value={id}>
                    {expressions[id]}
                  </option>
                ))}
              </select>
              <Icon name="arrow" />
            </span>
          </label>
          <label>
            毛绒过渡
            <span className="select">
              <select value={transition} onChange={(e) => setTransition(e.target.value as PlushTransition)}>
                {PLUSH_TRANSITIONS.map((id) => (
                  <option key={id} value={id}>
                    {transitions[id]}
                  </option>
                ))}
              </select>
              <Icon name="arrow" />
            </span>
          </label>
        </div>
      </section>
      <section className="panel gallery" aria-label="动画状态">
        <div className="section-heading">
          <h2>动画状态</h2>
          <div className="tabs">
            <button aria-pressed={gallery === 'flat'} onClick={() => setGallery('flat')}>
              扁平
            </button>
            <button aria-pressed={gallery === 'plush'} onClick={() => setGallery('plush')}>
              毛绒
            </button>
          </div>
        </div>
        <div className={`states ${gallery}-states`}>
          {gallery === 'flat'
            ? flatStates.map((id) => (
                <button
                  key={id}
                  aria-label={states[id]}
                  aria-pressed={id === flat}
                  onClick={() => selectMotion(id)}
                >
                  <BloubBot {...appearance} paper={thumbnail} size={54} state={id} frozenAt={POSES[id]} />
                  {states[id]}
                </button>
              ))
            : PLUSH_STATES.map((id) => (
                <button
                  key={id}
                  aria-label={states[id]}
                  aria-pressed={id === plush}
                  onClick={() => selectMotion(id)}
                >
                  <PlushBot {...plushAppearance} size={54} state={id} frozenAt={1} />
                  {states[id]}
                </button>
              ))}
        </div>
      </section>
    </main>
  )
}
