// @vitest-environment happy-dom
import { StrictMode, createRef, useState, type ReactNode } from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { describe, expect, it, vi } from 'vitest'
import BloubBot, { type BloubBotRef } from './BloubBot'
import { blockAt, defaultCycle } from '@/bot/cycles'
import { BotEngine } from '@/bot/engine'
import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID } from '@/bot/expressions'
import { RAYON } from '@/bot/repere'
import { DEFAULT_SHAPE, SHAPE_BY_ID } from '@/bot/skins'

/**
 * Le composant ne connait du temps que `requestAnimationFrame` : la remplacer
 * donne une horloge qu'on avance a la main, seule facon de mesurer une cadence
 * sans attendre une duree reelle. Rend aussi la boucle observable — savoir si
 * une image est en attente, c'est savoir si le bot dessine encore.
 */
function horlogeManuelle() {
  let attendue: FrameRequestCallback | null = null
  vi.stubGlobal('requestAnimationFrame', (rappel: FrameRequestCallback) => {
    attendue = rappel
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', () => {
    attendue = null
  })
  return {
    get tourne() {
      return attendue !== null
    },
    avance(ms: number) {
      const rappel = attendue
      attendue = null
      flushSync(() => rappel?.(ms))
    },
  }
}

function render(node: ReactNode, host: HTMLElement) {
  const root = createRoot(host)
  flushSync(() => root.render(node))
  return () => root.unmount()
}

describe('BloubBot React', () => {
  it('rend une image figee et expose son controleur', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    let bot: BloubBotRef | null | undefined
    const dispose = render(
      <BloubBot
        frozenAt={0}
        ref={(value) => {
          bot = value
        }}
      />,
      host
    )

    await Promise.resolve()
    expect(host.querySelector('svg')).toBe(bot?.svg)
    expect(host.querySelector('mask path')?.getAttribute('d')).toBeTruthy()

    dispose()
    host.remove()
  })

  it('notifie les changements controles et rend une date exacte', async () => {
    const host = document.createElement('div')
    const onBlockChange = vi.fn()
    const onStateChange = vi.fn()
    let bot: BloubBotRef | null | undefined
    const dispose = render(
      <BloubBot
        frozenAt={0}
        cycle={defaultCycle().blocks}
        onBlockChange={onBlockChange}
        onStateChange={onStateChange}
        ref={(value) => {
          bot = value
        }}
      />,
      host
    )

    await Promise.resolve()
    bot!.seek(1)
    expect(onBlockChange).toHaveBeenCalledWith(1)
    bot!.renderAt(3)
    expect(onStateChange).toHaveBeenCalled()

    dispose()
  })

  it("la bride fps dessine moins souvent que la cadence de l'ecran", async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const horloge = horlogeManuelle()
    const host = document.createElement('div')
    const onElapsedChange = vi.fn()
    const dispose = render(
      <BloubBot cycle={defaultCycle().blocks} playing fps={30} onElapsedChange={onElapsedChange} />,
      host
    )
    await Promise.resolve()

    // Neuf images d'un ecran a 60 Hz : a 30 par seconde, une sur deux suffit.
    // Entre deux images dessinees la boucle dort : le minuteur la rend a l'ecran.
    for (let image = 1; image <= 9; image += 1) {
      vi.advanceTimersByTime(16)
      horloge.avance(image * 16)
    }

    expect(onElapsedChange.mock.calls.length).toBeGreaterThan(2)
    expect(onElapsedChange.mock.calls.length).toBeLessThan(6)

    dispose()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it('sous la bride fps, la boucle dort au lieu de demander chaque image', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const horloge = horlogeManuelle()
    const host = document.createElement('div')
    const dispose = render(<BloubBot cycle={defaultCycle().blocks} playing fps={30} />, host)
    await Promise.resolve()

    horloge.avance(16)
    horloge.avance(32)
    // une image vient d'etre dessinee : rien n'est demande a l'ecran avant le reveil
    expect(horloge.tourne).toBe(false)
    vi.advanceTimersByTime(30)
    expect(horloge.tourne).toBe(true)

    // sans bride, chaque image de l'ecran est demandee
    dispose()
    const libre = render(<BloubBot cycle={defaultCycle().blocks} playing />, host)
    await Promise.resolve()
    horloge.avance(16)
    horloge.avance(32)
    expect(horloge.tourne).toBe(true)

    libre()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("des bots de la meme bride dessinent sur les memes images, avec une seule demande a l'ecran", async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    let demandes = 0
    let attendue: FrameRequestCallback | null = null
    vi.stubGlobal('requestAnimationFrame', (rappel: FrameRequestCallback) => {
      demandes += 1
      attendue = rappel
      return demandes
    })
    vi.stubGlobal('cancelAnimationFrame', () => {
      attendue = null
    })
    const avance = (ms: number) => {
      const rappel = attendue
      attendue = null
      flushSync(() => rappel?.(ms))
    }
    const host = document.createElement('div')
    const images: Array<[string, number]> = []
    let instant = 0
    const premier = render(
      <BloubBot
        cycle={defaultCycle().blocks}
        playing
        fps={30}
        onElapsedChange={() => images.push(['a', instant])}
      />,
      host
    )
    await Promise.resolve()
    instant = 16
    avance(16)
    await Promise.resolve()
    const secondHost = document.createElement('div')
    const second = render(
      <BloubBot
        cycle={defaultCycle().blocks}
        playing
        fps={30}
        onElapsedChange={() => images.push(['b', instant])}
      />,
      secondHost
    )
    await Promise.resolve()
    images.length = 0
    const avant = demandes

    for (let image = 2; image <= 12; image += 1) {
      vi.advanceTimersByTime(16)
      instant = image * 16
      avance(instant)
      await Promise.resolve()
    }

    const instantsDe = (bot: string) => images.filter(([qui]) => qui === bot).map(([, quand]) => quand)
    expect(instantsDe('a').length).toBeGreaterThanOrEqual(3)
    expect(instantsDe('b')).toEqual(instantsDe('a'))
    expect(demandes - avant).toBeLessThanOrEqual(11)

    premier()
    second()
    expect(attendue).toBe(null)
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("sous une bride lente, le sommeil entre deux images ne ralentit pas l'animation", async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
    const horloge = horlogeManuelle()
    const host = document.createElement('div')
    const onElapsedChange = vi.fn()
    const dispose = render(
      <BloubBot
        cycle={[{ state: 'idle', duration: 100 }]}
        playing
        fps={5}
        onElapsedChange={onElapsedChange}
      />,
      host
    )
    await Promise.resolve()

    // a 5 images par seconde, la boucle dort 200 ms entre deux images
    for (let image = 0; image <= 10; image += 1) {
      vi.advanceTimersByTime(200)
      horloge.avance(1000 + image * 200)
    }

    // dix sommeils de 200 ms : pres de 2 s d'animation, a une image pres (l'arrondi peut en reporter une)
    const ecoule = onElapsedChange.mock.lastCall?.[0] ?? 0
    expect(ecoule).toBeGreaterThan(1.7)
    expect(ecoule).toBeLessThan(2.1)

    dispose()
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  it("suspend la boucle quand le bot sort de l'ecran, et la reprend", async () => {
    const horloge = horlogeManuelle()
    let regarde: ((entrees: { isIntersecting: boolean }[]) => void) | undefined
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(rappel: (entrees: { isIntersecting: boolean }[]) => void) {
          regarde = rappel
        }
        observe() {}
        disconnect() {}
      }
    )
    const host = document.createElement('div')
    const dispose = render(<BloubBot cycle={defaultCycle().blocks} playing />, host)
    await Promise.resolve()
    expect(horloge.tourne).toBe(true)

    regarde?.([{ isIntersecting: false }])
    await Promise.resolve()
    expect(horloge.tourne).toBe(false)

    regarde?.([{ isIntersecting: true }])
    await Promise.resolve()
    expect(horloge.tourne).toBe(true)

    dispose()
    vi.unstubAllGlobals()
  })

  it('initialPhase fait partir le bot de cette date du montage', async () => {
    horlogeManuelle()
    const blocs = defaultCycle().blocks
    const phase = blocs[0]!.duration + 0.4
    const { index, elapsed } = blockAt(blocs, phase)
    const onBlockChange = vi.fn()
    const host = document.createElement('div')
    const dispose = render(
      <BloubBot cycle={blocs} playing initialPhase={phase} onBlockChange={onBlockChange} />,
      host
    )
    await Promise.resolve()

    // Le moteur de reference : l'etat du bloc, commence `elapsed` secondes avant la date.
    const reference = new BotEngine(
      RAYON,
      blocs[index]!.state,
      SHAPE_BY_ID.get(DEFAULT_SHAPE)!.radii,
      EXPRESSION_BY_ID.get(DEFAULT_EXPRESSION)!
    )
    reference.reset(blocs[index]!.state, phase - elapsed)
    expect(index).toBeGreaterThan(0)
    expect(host.querySelector('mask path')?.getAttribute('d')).toBe(reference.sample(phase).bodyPath)
    expect(onBlockChange).not.toHaveBeenCalled()

    dispose()
    vi.unstubAllGlobals()
  })

  it("paused arrete le bot au repos, sans saut, et joue jusqu'au bout un changement", async () => {
    const horloge = horlogeManuelle()
    const host = document.createElement('div')
    const root = createRoot(host)
    const cycle = [{ state: 'idle' as const, duration: 100 }]
    function update(paused: boolean, expression: string = DEFAULT_EXPRESSION) {
      flushSync(() => root.render(<BloubBot cycle={cycle} paused={paused} expression={expression} />))
    }
    update(false)
    let ms = 1000
    const images = async (n: number) => {
      for (let i = 0; i < n && horloge.tourne; i++) {
        horloge.avance((ms += 16))
        await Promise.resolve()
      }
    }
    await images(30)
    expect(horloge.tourne).toBe(true)

    // la pause attend le repos, puis la boucle s'eteint : l'image reste celle de l'arret
    update(true)
    await Promise.resolve()
    const debut = ms
    while (horloge.tourne && ms - debut < 5000) {
      horloge.avance((ms += 16))
      await Promise.resolve()
    }
    expect(horloge.tourne).toBe(false)
    const arret = host.innerHTML

    // la reprise repart de la meme pose : la premiere image a un `dt` nul
    update(false)
    await Promise.resolve()
    expect(horloge.tourne).toBe(true)
    horloge.avance((ms += 5000))
    await Promise.resolve()
    expect(host.innerHTML).toBe(arret)
    await images(10)
    expect(host.innerHTML).not.toBe(arret)

    // un changement pendant la pause rallume la boucle le temps du morph, puis l'eteint
    update(true)
    await Promise.resolve()
    while (horloge.tourne) {
      horloge.avance((ms += 16))
      await Promise.resolve()
    }
    update(true, 'surpris')
    await Promise.resolve()
    expect(horloge.tourne).toBe(true)
    let dessine = 0
    while (horloge.tourne && dessine < 400) {
      horloge.avance((ms += 16))
      dessine++
      await Promise.resolve()
    }
    expect(horloge.tourne).toBe(false)
    // le morph est fini : au moins sa duree, a 16 ms par image (la premiere a un `dt` nul)
    expect((dessine - 1) * 0.016).toBeGreaterThanOrEqual(BotEngine.SHAPE_MORPH)

    root.unmount()
    vi.unstubAllGlobals()
  })

  it('keeps a controlled seek offset when React echoes the block back', () => {
    const bot = createRef<BloubBotRef>()
    const elapsed = vi.fn()
    const cycle = defaultCycle().blocks
    function Player() {
      const [block, setBlock] = useState(0)
      const [state, setState] = useState(cycle[0]!.state)
      return (
        <BloubBot
          ref={bot}
          cycle={cycle}
          block={block}
          state={state}
          onBlockChange={setBlock}
          onStateChange={setState}
          onElapsedChange={elapsed}
        />
      )
    }
    const dispose = render(<Player />, document.createElement('div'))
    try {
      elapsed.mockClear()
      flushSync(() => bot.current!.seek(2, 0.37))
      expect(elapsed.mock.calls).toEqual([[0.37]])
    } finally {
      dispose()
    }
  })

  it('only observes live avatars and cleans up a Strict Mode remount', () => {
    const clock = horlogeManuelle()
    const watched = new Set<Element>()
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        element?: Element
        observe(element: Element) {
          this.element = element
          watched.add(element)
        }
        disconnect() {
          if (this.element) watched.delete(this.element)
        }
      }
    )
    const bot = createRef<BloubBotRef>()
    const root = createRoot(document.createElement('div'))
    function update(frozenAt?: number) {
      flushSync(() =>
        root.render(
          <StrictMode>
            <BloubBot ref={bot} frozenAt={frozenAt} />
          </StrictMode>
        )
      )
    }
    try {
      update(1)
      const svg = bot.current!.svg
      expect(watched.size).toBe(0)
      expect(clock.tourne).toBe(false)
      update()
      expect(watched).toEqual(new Set([svg]))
      expect(clock.tourne).toBe(true)
      update(2)
      expect(bot.current!.svg).toBe(svg)
      expect(watched.size).toBe(0)
      expect(clock.tourne).toBe(false)
      update()
    } finally {
      root.unmount()
      vi.unstubAllGlobals()
    }
    expect(watched.size).toBe(0)
    expect(clock.tourne).toBe(false)
    expect(bot.current).toBeNull()
  })
})
