import { useEffect, useState, type FormEvent } from 'react'
import { t } from '@/i18n'
import {
  FONDS_GIF,
  FORMATS_CYCLE,
  cycleAccepteTransparence,
  videoPossible,
  type FondGif,
  type FormatCycle,
} from '@/ui/export'
import { useModalDialog } from '@/ui/useModalDialog'

export default function CycleDialog(props: {
  avancement: number | null
  erreur: boolean
  open: boolean
  format: FormatCycle
  fond: FondGif
  onOpenChange: (value: boolean) => void
  onFormatChange: (value: FormatCycle) => void
  onFondChange: (value: FondGif) => void
  onConfirm: () => void
  onCancel: () => void
}) {
  const box = useModalDialog(props.open)
  const [formats] = useState(() => FORMATS_CYCLE.filter((format) => format !== 'mp4' || videoPossible()))
  const busy = props.avancement !== null
  const percent = Math.round((props.avancement ?? 0) * 100)

  useEffect(() => {
    if (!formats.includes(props.format)) props.onFormatChange(formats[0]!)
  }, [props.format, props.onFormatChange, formats])

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!busy) props.onConfirm()
  }

  function close() {
    if (busy) props.onCancel()
    props.onOpenChange(false)
  }

  return (
    <dialog
      ref={box}
      className="dialogue m-auto w-80 rounded-2xl bg-white p-5 text-[var(--ink)] shadow-xl"
      aria-label={t('timeline.export')}
      onClose={() => props.onOpenChange(false)}
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
    >
      <form className="flex flex-col gap-4" onSubmit={confirm}>
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">{t('timeline.export')}</h2>
          <p className="text-xs text-[var(--muted)]">{t('export.cycleDetail')}</p>
        </div>
        <fieldset className="flex flex-col gap-1" disabled={busy}>
          <legend className="sr-only">{t('export.cycleFormat')}</legend>
          {formats.map((choice, index) => (
            <label
              key={choice}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition hover:bg-black/5"
            >
              <input
                type="radio"
                name="format"
                value={choice}
                checked={choice === props.format}
                autoFocus={index === 0}
                className="accent-[var(--ink)]"
                onChange={() => props.onFormatChange(choice)}
              />
              <span className="flex flex-col">
                {t(`export.cycle_${choice}`)}
                <span className="text-xs text-[var(--muted)]">{t(`export.cycle_${choice}_aide`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {cycleAccepteTransparence(props.format) && (
          <fieldset className="flex flex-col gap-1" disabled={busy}>
            <legend className="sr-only">{t('export.gifBackground')}</legend>
            {FONDS_GIF.map((choice) => (
              <label
                key={choice}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition hover:bg-black/5"
              >
                <input
                  type="radio"
                  name="fondCycle"
                  value={choice}
                  checked={choice === props.fond}
                  className="accent-[var(--ink)]"
                  onChange={() => props.onFondChange(choice)}
                />
                {t(`export.fond_${choice}`)}
              </label>
            ))}
          </fieldset>
        )}
        {props.erreur && !busy && (
          <p className="text-xs text-[var(--danger)]" role="alert">
            {t('export.failed')}
          </p>
        )}
        {busy ? (
          <div className="flex flex-col gap-1.5">
            <div className="h-1.5 overflow-hidden rounded-full bg-black/10">
              <div className="h-full rounded-full bg-[var(--ink)]" style={{ width: `${percent}%` }} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs tabular-nums text-[var(--muted)]">
                {t('export.cycleProgress')} {percent} %
              </p>
              <button
                type="button"
                className="h-7 cursor-pointer rounded-lg px-2 text-xs text-[var(--muted)] transition hover:bg-black/5"
                onClick={close}
              >
                {t('dialog.cancel')}
              </button>
            </div>
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <button
              type="button"
              className="h-8 cursor-pointer rounded-lg px-3 text-xs text-[var(--muted)] transition hover:bg-black/5"
              onClick={close}
            >
              {t('dialog.cancel')}
            </button>
            <button
              type="submit"
              className="h-8 cursor-pointer rounded-lg bg-[var(--ink)] px-3 text-xs text-[var(--paper)] transition hover:opacity-90 active:scale-95"
            >
              {props.erreur ? t('export.cycleReessayer') : t('export.gifConfirm')}
            </button>
          </div>
        )}
      </form>
    </dialog>
  )
}
