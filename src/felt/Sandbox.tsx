import { useEffect, useState } from 'react'
import { EXPRESSIONS, type ExpressionId } from '@/bot/expressions'
import { COLORS } from '@/bot/skins'
import { PLUSH_CHARACTERS, PLUSH_SHAPES, PLUSH_STATES, PlushBot, type PlushState } from '@/plush'

/** le visage propre au bot : celui du personnage, `neutre` pour une forme */
const PROPRE = 'propre'
// 24 a 40 : les tailles des avatars d'openbot
const TAILLES = [24, 32, 40, 46, 96, 200]

/*
 * Le parcours : une suite d'etats et de visages, pour regarder les transitions sans
 * toucher aux menus. Changements rapproches (0,25 s) compris, pour voir les fondus
 * interrompus.
 */
const PARCOURS: [PlushState, string, number][] = [
  ['idle', PROPRE, 1.6],
  ['wink', PROPRE, 1.2],
  ['idle', 'heureux', 1.4],
  ['wide', 'heureux', 1.2],
  ['idle', 'triste', 0.25],
  ['idle', 'surpris', 1.4],
  ['thinking', 'surpris', 2.4],
  ['notify', PROPRE, 1.8],
  ['thinking', PROPRE, 0.25],
  ['idle', PROPRE, 1.6],
]

export default function Sandbox() {
  const params = new URLSearchParams(location.hash.slice(1))
  const [taille, setTaille] = useState(Number(params.get('taille')) || 96)
  const [etat, setEtat] = useState<PlushState>((params.get('etat') as PlushState | null) ?? 'idle')
  const [expression, setExpression] = useState(params.get('expression') ?? PROPRE)
  const [couleur, setCouleur] = useState(params.get('couleur') ?? 'bleu')
  const [fige, setFige] = useState(params.has('fige'))
  // `#yeux=1.25` : l'echelle des yeux d'un avatar petit ; `#pause` : arrete au repos, comme au survol
  const [yeux, setYeux] = useState(Number(params.get('yeux')) || 1)
  const [pause, setPause] = useState(params.has('pause'))
  /*
   * `#survol` : comme dans openbot, chaque bot est en pause sauf sous la souris. Sans `follow` :
   * celui de `BloubBot` est le regard de la vue des reglages (un tour complet, la tete tournee
   * vers le panneau), pas un survol d'avatar.
   */
  const [survol, setSurvol] = useState(params.has('survol'))
  const [sous, setSous] = useState<string | null>(null)
  const enPause = (id: string) => (survol ? sous !== id : pause)
  // Instant fige : `#fige&t=2.5`, ou pas a pas depuis l'outil d'enregistrement (`__instant`)
  const [instant, setInstant] = useState(Number(params.get('t')) || 1)
  useEffect(() => {
    const tools = {
      __instant: setInstant,
      __pause: setPause,
      __etat: (s: PlushState, e?: string) => {
        setEtat(s)
        if (e) setExpression(e)
      },
    }
    Object.assign(window, tools)
    return () => {
      for (const key of Object.keys(tools)) Reflect.deleteProperty(window, key)
    }
  }, [])
  const figeA = () => (fige ? instant : undefined)
  const visage = () => (expression === PROPRE ? undefined : (expression as ExpressionId))

  const [parcours, setParcours] = useState(params.has('parcours'))
  useEffect(() => {
    if (!parcours) return
    let timer: ReturnType<typeof setTimeout>
    function etape(i: number) {
      const [s, e, duree] = PARCOURS[i % PARCOURS.length]!
      setEtat(s)
      setExpression(e)
      timer = setTimeout(() => etape(i + 1), duree * 1000)
    }
    etape(0)
    return () => clearTimeout(timer)
  }, [parcours])

  const choix = (
    label: string,
    valeurs: readonly (string | number)[],
    actuelle: string | number,
    pose: (v: string) => void
  ) => (
    <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
      {label}
      <select value={String(actuelle)} onChange={(e) => pose(e.currentTarget.value)}>
        {valeurs.map((v) => (
          <option key={v} value={String(v)}>
            {String(v)}
          </option>
        ))}
      </select>
    </label>
  )
  const case_ = (label: string, actuelle: boolean, pose: (v: boolean) => void) => (
    <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
      <input type="checkbox" checked={actuelle} onChange={(e) => pose(e.currentTarget.checked)} />
      {label}
    </label>
  )
  const grille = () => ({
    display: 'grid',
    gridTemplateColumns: `repeat(auto-fill, ${Math.max(taille, 60) + 24}px)`,
    gap: '12px',
    alignItems: 'end',
    marginBottom: '32px',
  })
  const legende = { color: '#8e8e93', fontSize: '12px', textAlign: 'center' } as const

  return (
    <main style={{ padding: '24px' }}>
      <div style={{ display: 'flex', gap: '20px', flexWrap: 'wrap', marginBottom: '24px' }}>
        {choix('taille', TAILLES, taille, (v) => setTaille(Number(v)))}
        {choix('etat', PLUSH_STATES, etat, (v) => setEtat(v as PlushState))}
        {choix('expression', [PROPRE, ...EXPRESSIONS.map((e) => e.id)], expression, setExpression)}
        <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          couleur
          <select value={couleur} onChange={(e) => setCouleur(e.currentTarget.value)}>
            {COLORS.map((c) => (
              <option key={c.id} value={c.id}>
                {c.id}
              </option>
            ))}
          </select>
          <input
            type="color"
            value={COLORS.find((c) => c.id === couleur)?.hex ?? couleur}
            onChange={(e) => setCouleur(e.currentTarget.value)}
          />
        </label>
        {case_('parcours', parcours, setParcours)}
        {case_('figer', fige, setFige)}
        {case_('pause', pause, setPause)}
        {case_('survol', survol, setSurvol)}
        <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          yeux
          <input
            type="range"
            min="1"
            max="1.6"
            step="0.05"
            value={yeux}
            onChange={(e) => setYeux(Number(e.currentTarget.value))}
          />
          <span style={{ fontVariantNumeric: 'tabular-nums', width: '3ch' }}>{yeux.toFixed(2)}</span>
        </label>
      </div>

      <div style={grille()}>
        {PLUSH_CHARACTERS.map((c, i) => (
          <figure
            key={c.id}
            style={{ margin: 0 }}
            onMouseEnter={() => setSous(c.id)}
            onMouseLeave={() => setSous(null)}
          >
            <PlushBot
              character={c.id}
              size={taille}
              state={etat}
              expression={visage()}
              initialPhase={i * 0.73}
              frozenAt={figeA()}
              paused={enPause(c.id)}
              eyeScale={yeux}
            />
            <figcaption style={legende}>{c.id}</figcaption>
          </figure>
        ))}
      </div>

      <div style={grille()}>
        {PLUSH_SHAPES.map((forme, i) => (
          <figure
            key={forme}
            style={{ margin: 0 }}
            onMouseEnter={() => setSous(forme)}
            onMouseLeave={() => setSous(null)}
          >
            <PlushBot
              shape={forme}
              color={couleur}
              size={taille}
              state={etat}
              expression={visage()}
              initialPhase={i * 0.61}
              frozenAt={figeA()}
              paused={enPause(forme)}
              eyeScale={yeux}
            />
            <figcaption style={legende}>{forme}</figcaption>
          </figure>
        ))}
      </div>
    </main>
  )
}
