import { Fragment, useEffect, useState } from 'react'
import { PLUSH_TRANSITIONS, PlushBot, type PlushCharacterId, type PlushShapeId } from '@/plush'

/*
 * `felt.html#transitions` : les changements de corps, une ligne par `transition`,
 * memes changements au meme instant sur toutes les lignes. `__suivant()` avance d'un pas
 * pour les enregistrements ; `#transitions&auto` enchaine toutes les 1,6 s.
 */
const FORMES: PlushShapeId[] = ['cercle', 'losange', 'nuage', 'capsule', 'goutte', 'pentagone']
const PERSOS: PlushCharacterId[] = ['nexo', 'vita', 'cloe', 'malu']
const AUTO = 1600

export default function Transitions() {
  const params = new URLSearchParams(location.hash.slice(1))
  const taille = Number(params.get('taille')) || 160
  const couleur = params.get('couleur') ?? 'bleu'
  const seconde = params.get('couleur2') ?? 'rose'
  const [pas, setPas] = useState(0)
  const suivant = () => setPas((n) => n + 1)
  const [auto, setAuto] = useState(params.has('auto'))
  useEffect(() => {
    Object.assign(window, { __suivant: suivant })
    const timer = auto ? setInterval(suivant, AUTO) : undefined
    return () => {
      clearInterval(timer)
      Reflect.deleteProperty(window, '__suivant')
    }
  }, [auto])

  type Cible = { shape?: PlushShapeId; color?: string; character?: PlushCharacterId }
  const colonnes: { nom: string; cible: (n: number) => Cible }[] = [
    { nom: `formes, ${couleur}`, cible: (n) => ({ shape: FORMES[n % FORMES.length]!, color: couleur }) },
    {
      nom: `formes, ${seconde}`,
      cible: (n) => ({ shape: FORMES[(n + 3) % FORMES.length]!, color: seconde }),
    },
    { nom: 'personnages', cible: (n) => ({ character: PERSOS[n % PERSOS.length]! }) },
  ]
  const legende = { color: '#8e8e93', fontSize: '12px' } as const

  return (
    <main style={{ padding: '24px' }}>
      <div style={{ display: 'flex', gap: '20px', alignItems: 'center', marginBottom: '16px' }}>
        <button onClick={suivant}>suivant</button>
        <label style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <input type="checkbox" checked={auto} onChange={(e) => setAuto(e.currentTarget.checked)} />
          auto
        </label>
        <span style={legende}>pas {pas}</span>
      </div>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `90px repeat(${colonnes.length}, ${taille + 16}px)`,
          gap: '4px 12px',
          alignItems: 'center',
        }}
      >
        <span />
        {colonnes.map((c) => (
          <span key={c.nom} style={legende}>
            {c.nom}
          </span>
        ))}
        {PLUSH_TRANSITIONS.map((t, ligne) => (
          <Fragment key={t}>
            <span style={{ fontSize: '15px' }}>{t}</span>
            {colonnes.map((c, col) => (
              <PlushBot
                key={c.nom}
                transition={t}
                character={c.cible(pas).character}
                shape={c.cible(pas).shape}
                color={c.cible(pas).color}
                size={taille}
                initialPhase={ligne * 0.37 + col * 0.53}
              />
            ))}
          </Fragment>
        ))}
      </div>
    </main>
  )
}
