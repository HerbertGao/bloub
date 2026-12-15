import { useEffect, useEffectEvent, useRef, useState } from 'react'
import BotTile from '@/components/BotTile'
import Customizer from '@/components/Customizer'
import BloubBot, { type BloubBotRef } from '@/components/BloubBot'
import ExportBar from '@/components/ExportBar'
import CycleDialog from '@/components/CycleDialog'
import GifDialog from '@/components/GifDialog'
import Settings from '@/components/Settings'
import SideRail, { type ViewId } from '@/components/SideRail'
import Timeline from '@/components/Timeline'
import { nomDeCycle, t, useLanguage } from '@/i18n'
import {
  copie,
  copieTexte,
  cycleVersGif,
  cycleVersMp4,
  svgAutonome,
  telecharge,
  versGifAnime,
  versPng,
  versSvgAnime,
} from '@/ui/capture'
import {
  ACTION_BY_ID,
  ANIM_IMAGES,
  ANIM_PAS,
  CYCLE_TAILLE,
  FOND_GIF_DEFAUT,
  FORMAT_CYCLE_DEFAUT,
  GIF_IMAGES,
  GIF_PAS,
  BLANC,
  Abandon,
  couleurDeFond,
  cycleImages,
  cyclePas,
  nomFichier,
  type ActionId,
  type EtatExport,
  type FondGif,
  type FormatCycle,
} from '@/ui/export'
import { createPosition } from '@/ui/timeline'
import { HUMEURS } from '@/ui/gaze'
import { INTRO, INTRO_GAZE, POSE_AT, introDue } from '@/ui/intro'
import { ecris, lis, type NomStocke } from '@/ui/stockage'
import {
  blockAt,
  blocksWith,
  defaultCycle,
  makeBlock,
  parseCycles,
  totalDuration,
  type Cycle,
} from '@/bot/cycles'
import { DEFAULT_EXPRESSION, EXPRESSION_BY_ID } from '@/bot/expressions'
import { COLOR_BY_ID, DEFAULT_COLOR, DEFAULT_SHAPE, SHAPE_BY_ID } from '@/bot/skins'
import { POSES, SEQUENCE, STATES, type StateId } from '@/bot/states'

function readHash() {
  const params = new URLSearchParams(location.hash.slice(1))
  const asked = params.get('etat') as StateId | null
  const known = STATES.some((state) => state.id === asked)
  return {
    state: known ? asked! : ('idle' as StateId),
    named: known,
    playing: !params.has('stop'),
    gallery: params.has('planche'),
    arrivee: params.has('arrivee'),
  }
}

function stored(name: NomStocke, fallback: string, exists: (value: string) => boolean) {
  const value = lis(name)
  return value && exists(value) ? value : fallback
}

function locateInCycles(cycles: Cycle[], activeId: string, id: StateId) {
  const active = cycles.find((item) => item.id === activeId) ?? cycles[0]!
  const order = [active, ...cycles.filter((item) => item.id !== active.id)]
  for (const item of order) {
    const index = item.blocks.findIndex((candidate) => candidate.state === id)
    if (index >= 0) return { id: item.id, index }
  }
  return null
}

const REST = [makeBlock('idle')]
const ENTREE = [makeBlock('swirl'), makeBlock('idle')]
const ENTREE_CALME = [makeBlock('idle')]
const NOM = 'BLOUB'
const HUMEUR_MS = 4200
const RETARD_ARRIVEE = 400
const CONFIRMATION_MS = 1800

function readInitial() {
  const initial = readHash()
  const quietQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  const [navigationEntry] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[]
  const navigation = navigationEntry?.type ?? 'navigate'
  const initialIntro =
    initial.arrivee ||
    introDue({
      named: initial.named,
      gallery: initial.gallery,
      rechargement: navigation !== 'navigate',
      calme: quietQuery.matches,
    })

  const restored = parseCycles(lis('cycles'))
  const initialCycles = restored.length ? restored : [defaultCycle()]
  let initialActiveId = stored('cycle', initialCycles[0]!.id, (value) =>
    initialCycles.some((cycle) => cycle.id === value)
  )
  let initialBlock = 0
  if (initial.named) {
    const found = locateInCycles(initialCycles, initialActiveId, initial.state)
    if (found) {
      initialActiveId = found.id
      initialBlock = found.index
    }
  }

  return { initial, quietQuery, initialIntro, initialCycles, initialActiveId, initialBlock }
}

function usePreference(name: NomStocke, value: string) {
  const previous = useRef(value)
  useEffect(() => {
    if (previous.current !== value) ecris(name, value)
    previous.current = value
  }, [name, value])
}

const order = SEQUENCE.map((id) => STATES.find((state) => state.id === id)!)

export default function App() {
  useLanguage()
  const [{ initial, quietQuery, initialIntro, initialCycles, initialActiveId, initialBlock }] =
    useState(readInitial)
  const [gallery, setGallery] = useState(initial.gallery)
  const [quiet, setQuiet] = useState(quietQuery.matches)
  const [intro, setIntro] = useState(initialIntro)
  const [cycles, setCycles] = useState<Cycle[]>(initialCycles)
  const [activeId, setActiveId] = useState(initialActiveId)
  const [block, setBlock] = useState(initialBlock)
  const [position] = useState(createPosition)
  const cycle = cycles.find((item) => item.id === activeId) ?? cycles[0]!

  function locate(id: StateId) {
    return locateInCycles(cycles, activeId, id)
  }

  const initialCycle = initialCycles.find((item) => item.id === initialActiveId) ?? initialCycles[0]!
  const initialView: ViewId = initial.named ? 'animations' : 'personnaliser'
  const [state, setState] = useState<StateId>(
    initialIntro ? 'idle' : (initialCycle.blocks[initialBlock]?.state ?? 'idle')
  )
  const [view, setView] = useState<ViewId>(initialView)
  const [preview, setPreview] = useState(false)
  const [playing, setPlaying] = useState(initialIntro || (initial.playing && initialView === 'animations'))
  const [shape, setShape] = useState(() => stored('forme', DEFAULT_SHAPE, (value) => SHAPE_BY_ID.has(value)))
  const [color, setColor] = useState(() =>
    stored('couleur', DEFAULT_COLOR, (value) => COLOR_BY_ID.has(value))
  )
  const [expression, setExpression] = useState(() =>
    stored('expression', DEFAULT_EXPRESSION, (value) => EXPRESSION_BY_ID.has(value))
  )
  const [mood, setMood] = useState<string | null>(null)

  useEffect(() => {
    const save = () => ecris('cycles', JSON.stringify(cycles))
    const timer = cycles !== initialCycles ? setTimeout(save, 250) : undefined
    window.addEventListener('pagehide', save)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pagehide', save)
    }
  }, [cycles, initialCycles])
  usePreference('cycle', activeId)
  usePreference('forme', shape)
  usePreference('couleur', color)
  usePreference('expression', expression)

  const resume = useRef({ playing: initial.named && initial.playing, block: initialBlock })
  function changeView(next: ViewId) {
    if (next === view) return
    if (view === 'animations') resume.current = { playing, block }
    setIntro(false)
    setView(next)
    setBlock(next === 'animations' ? resume.current.block : 0)
    setPlaying(next === 'animations' ? resume.current.playing : next === 'reglages')
    setMood(null)
  }

  const played = intro
    ? INTRO
    : view === 'animations'
      ? cycle.blocks
      : view === 'reglages'
        ? quiet
          ? ENTREE_CALME
          : ENTREE
        : REST
  const bare = intro && block < POSE_AT
  const leftOpen = !bare && view === 'reglages'
  const rightOpen = !bare && view !== 'reglages'
  const displayedShape = view === 'reglages' || bare ? DEFAULT_SHAPE : shape

  function changeBlock(index: number) {
    setBlock(index)
    if (intro && index >= INTRO.length - 1) {
      setIntro(false)
      setPlaying(false)
    } else if (view === 'reglages' && index > 0) setPlaying(false)
  }

  function togglePreview(value: boolean) {
    setPreview(value)
    setPlaying(value)
  }

  useEffect(() => {
    if (view !== 'reglages') return
    bot.current?.seek(0, 0)
    let index = 0
    const timer = setInterval(() => setMood(HUMEURS[index++ % HUMEURS.length]!), HUMEUR_MS)
    return () => clearInterval(timer)
  }, [view])

  function addBlock(id: StateId) {
    setCycles((items) =>
      items.map((item) => (item.id === cycle.id ? { ...item, blocks: blocksWith(item.blocks, id) } : item))
    )
  }

  const bot = useRef<BloubBotRef>(null)
  function onSeek(seconds: number) {
    const target = blockAt(cycle.blocks, seconds)
    bot.current?.seek(target.index, target.elapsed)
  }

  const [exportBarHidden, setExportBarHidden] = useState(bare)
  useEffect(() => {
    if (bare || !exportBarHidden) return
    const timer = setTimeout(() => setExportBarHidden(false), RETARD_ARRIVEE)
    return () => clearTimeout(timer)
  }, [bare, exportBarHidden])

  const [cycleDialog, setCycleDialog] = useState(false)
  const [cycleFormat, setCycleFormat] = useState<FormatCycle>(FORMAT_CYCLE_DEFAUT)
  const [cycleBackground, setCycleBackground] = useState<FondGif>(FOND_GIF_DEFAUT)
  const [cycleProgress, setCycleProgress] = useState<number | null>(null)
  const [cycleError, setCycleError] = useState(false)
  const cycleAbort = useRef<AbortController | null>(null)

  async function exportCycle() {
    if (cycleProgress !== null) return
    setCycleError(false)
    const controller = new AbortController()
    cycleAbort.current = controller
    const blocks = cycle.blocks
    const format = cycleFormat
    const images = cycleImages(totalDuration(blocks), format)
    const step = cyclePas(format)
    const size = CYCLE_TAILLE[format]
    const settings = { shape, color, expression }
    setCycleProgress(0)
    try {
      const mp4 = format === 'mp4'
      const file = mp4
        ? await cycleVersMp4(
            settings,
            blocks,
            size,
            images,
            step,
            BLANC,
            (done, total) => setCycleProgress(done / total),
            controller.signal
          )
        : await cycleVersGif(
            settings,
            blocks,
            size,
            images,
            step,
            couleurDeFond(cycleBackground),
            (done, total) => setCycleProgress(done / total),
            controller.signal
          )
      telecharge(file, nomFichier(nomDeCycle(cycle), '', '', mp4 ? 'mp4' : 'gif'))
      setCycleDialog(false)
    } catch (error) {
      if (!(error instanceof Abandon)) setCycleError(true)
    } finally {
      setCycleProgress(null)
      cycleAbort.current = null
    }
  }

  const [exportState, setExportState] = useState<EtatExport>('pret')
  const [gifBackground, setGifBackground] = useState<FondGif>(FOND_GIF_DEFAUT)
  const [gifDialog, setGifDialog] = useState(false)
  const confirmation = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  async function exportAvatar(id: ActionId, confirmed = false) {
    if (exportState === 'occupe') return
    if (!confirmed && ACTION_BY_ID.get(id)?.mode === 'gif') return setGifDialog(true)
    const action = ACTION_BY_ID.get(id)
    const svg = bot.current?.svg
    if (!action || !svg) return
    clearTimeout(confirmation.current)
    setExportState('occupe')
    const filename = () => nomFichier(shape, expression, color, action.extension, action.suffixe)
    try {
      if (action.mode === 'anime') {
        telecharge(
          await versSvgAnime({ shape, color, expression }, action.taille, ANIM_IMAGES, ANIM_PAS),
          filename()
        )
        setExportState('exporte')
      } else if (action.mode === 'gif') {
        telecharge(
          await versGifAnime(
            { shape, color, expression },
            action.taille,
            GIF_IMAGES,
            GIF_PAS,
            couleurDeFond(gifBackground)
          ),
          filename()
        )
        setExportState('exporte')
      } else {
        const markup = svgAutonome(svg, action.taille)
        if (action.mode === 'copieImage') {
          await copie(versPng(markup, action.taille))
          setExportState('copie')
        } else if (action.mode === 'copieTexte') {
          await copieTexte(markup)
          setExportState('copie')
        } else {
          telecharge(
            action.extension === 'svg'
              ? new Blob([markup], { type: 'image/svg+xml' })
              : await versPng(markup, action.taille),
            filename()
          )
          setExportState('exporte')
        }
      }
    } catch {
      setExportState('erreur')
    }
    confirmation.current = setTimeout(() => setExportState('pret'), CONFIRMATION_MS)
  }

  const writtenHash = useRef('')
  useEffect(() => {
    if (view !== 'animations' || gallery) return
    const hash = `#etat=${state}${playing ? '' : '&stop'}`
    if (hash === location.hash) return
    writtenHash.current = hash
    location.replace(hash)
  }, [view, state, playing, gallery])

  const onHashChange = useEffectEvent(() => {
    if (location.hash === writtenHash.current && writtenHash.current) {
      writtenHash.current = ''
      return
    }
    const next = readHash()
    if (next.arrivee && !initial.arrivee) return location.reload()
    setGallery(next.gallery)
    if (next.gallery || !next.named) return
    const found = locate(next.state)
    if (!found) return
    changeView('animations')
    setActiveId(found.id)
    setBlock(found.index)
    setPlaying(next.playing)
  })

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.key === 'Escape' && preview) togglePreview(false)
  })

  useEffect(() => {
    const onQuiet = (event: MediaQueryListEvent) => setQuiet(event.matches)
    quietQuery.addEventListener('change', onQuiet)
    window.addEventListener('hashchange', onHashChange)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      quietQuery.removeEventListener('change', onQuiet)
      window.removeEventListener('hashchange', onHashChange)
      window.removeEventListener('keydown', onKeyDown)
      clearTimeout(confirmation.current)
      cycleAbort.current?.abort()
    }
  }, [quietQuery])

  return !gallery ? (
    <>
      <h1 className="sr-only">{t('app.name')}</h1>
      {!preview ? (
        <SideRail view={view} onViewChange={changeView} className="rail" inert={bare} />
      ) : (
        <button
          type="button"
          className="fixed top-5 right-5 z-30 flex cursor-pointer items-center gap-1.5 rounded-lg bg-white/80 px-2.5 py-1.5 text-xs text-[var(--muted)] shadow-sm backdrop-blur transition hover:text-[var(--ink)]"
          onClick={() => togglePreview(false)}
        >
          {t('preview.exit')}
          <kbd className="rounded bg-black/5 px-1 py-0.5 text-[10px]">{t('preview.key')}</kbd>
        </button>
      )}
      <div
        className={`scene min-h-full items-stretch justify-center p-8 max-lg:flex max-lg:flex-col max-lg:gap-10 max-lg:px-5 ${!preview && view === 'animations' ? 'pb-[calc(var(--timeline)_+_1rem)]' : ''} ${!preview ? 'max-lg:pt-20' : ''} ${bare || preview ? 'scene--seule' : view === 'reglages' ? 'scene--gauche' : ''}`}
      >
        {!preview && (
          <aside
            className={`panneau scene__gauche w-full lg:flex lg:h-[calc(100dvh_-_3rem_-_var(--timeline))] lg:w-80 lg:shrink-0 lg:flex-col lg:justify-center lg:self-start lg:-translate-y-12 lg:pl-14 ${leftOpen ? 'panneau--ouvert max-lg:order-2' : 'max-lg:hidden'}`}
          >
            <Settings />
          </aside>
        )}
        <main
          className={`scene__avatar relative flex flex-1 items-center justify-center max-lg:order-1 max-lg:flex-col max-lg:gap-4 lg:self-start ${preview ? 'lg:min-h-[calc(100dvh_-_4rem)]' : 'lg:min-h-[calc(100dvh_-_3rem_-_var(--timeline))]'}`}
        >
          <div
            className={`avatar flex aspect-square w-full items-center justify-center ${preview ? 'max-w-[min(560px,calc(100dvh_-_6rem))]' : 'max-w-[min(460px,calc(100dvh_-_var(--timeline)_-_7rem))]'} ${bare ? 'avatar--intro' : ''} ${view === 'reglages' && !preview ? 'avatar--geant' : ''}`}
          >
            <BloubBot
              ref={bot}
              className="h-auto max-w-full"
              state={state}
              block={block}
              playing={playing}
              onStateChange={setState}
              onBlockChange={changeBlock}
              onElapsedChange={position.set}
              onPlayingChange={setPlaying}
              cycle={played}
              size={preview ? 560 : 440}
              shape={displayedShape}
              color={color}
              expression={mood ?? expression}
              follow={view === 'reglages'}
              gaze={intro ? INTRO_GAZE : null}
              ariaLabel={t('app.botAria')}
            />
          </div>
          {view === 'personnaliser' && !preview && (
            <>
              <div
                className={`barre-export ${bare || exportBarHidden ? 'barre-export--cachee' : ''}`}
                inert={bare || exportBarHidden ? true : undefined}
              >
                <ExportBar etat={exportState} onExport={exportAvatar} />
              </div>
              <GifDialog
                open={gifDialog}
                fond={gifBackground}
                onOpenChange={setGifDialog}
                onFondChange={setGifBackground}
                onConfirm={() => void exportAvatar('gif', true)}
              />
            </>
          )}
          {view === 'animations' && !preview && (
            <CycleDialog
              open={cycleDialog}
              format={cycleFormat}
              fond={cycleBackground}
              avancement={cycleProgress}
              erreur={cycleError}
              onOpenChange={setCycleDialog}
              onFormatChange={setCycleFormat}
              onFondChange={setCycleBackground}
              onConfirm={() => void exportCycle()}
              onCancel={() => cycleAbort.current?.abort()}
            />
          )}
        </main>
        {!preview && (
          <aside
            className={`panneau scene__droite w-full lg:w-80 lg:shrink-0 ${rightOpen ? 'panneau--ouvert max-lg:order-2' : 'max-lg:hidden'}`}
          >
            {view === 'animations' ? (
              <>
                <h2 className="text-sm font-semibold">{t('panel.animations')}</h2>
                <div className="mt-2 grid grid-cols-4 gap-1.5">
                  {order.map((item) => (
                    <BotTile
                      key={item.id}
                      label={t(`states.${item.id}`)}
                      selected={item.id === state}
                      state={item.id}
                      shape={shape}
                      color={color}
                      expression={expression}
                      frozenAt={POSES[item.id]}
                      onClick={() => addBlock(item.id)}
                    />
                  ))}
                </div>
              </>
            ) : (
              <Customizer
                shape={shape}
                color={color}
                expression={expression}
                onShapeChange={setShape}
                onColorChange={setColor}
                onExpressionChange={setExpression}
              />
            )}
          </aside>
        )}
      </div>
      {view === 'reglages' && !preview && (
        <p className="wordmark" aria-hidden="true">
          {NOM}
        </p>
      )}
      {view === 'animations' && !preview && (
        <Timeline
          cycles={cycles}
          activeId={activeId}
          block={block}
          playing={playing}
          position={position}
          shape={shape}
          color={color}
          expression={expression}
          onCyclesChange={setCycles}
          onActiveIdChange={setActiveId}
          onBlockChange={setBlock}
          onPlayingChange={setPlaying}
          onSeek={onSeek}
          onPreview={() => togglePreview(true)}
          onExport={() => {
            setCycleError(false)
            setCycleDialog(true)
          }}
        />
      )}
    </>
  ) : (
    <div className="p-5">
      <a className="text-xs text-[var(--muted)] underline underline-offset-2" href="#">
        {t('gallery.back')}
      </a>
      <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-3">
        {order.map((item) => (
          <figure key={item.id} className="flex flex-col items-center">
            <BloubBot
              state={item.id}
              size={210}
              shape={shape}
              color={color}
              expression={expression}
              frozenAt={POSES[item.id]}
              ariaLabel={t(`states.${item.id}`)}
            />
            <figcaption className="text-xs text-[var(--muted)]">{t(`states.${item.id}`)}</figcaption>
          </figure>
        ))}
      </div>
    </div>
  )
}
