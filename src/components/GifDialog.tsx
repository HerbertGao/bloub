import { type FormEvent } from 'react'
import { t } from '@/i18n'
import { FONDS_GIF, type FondGif } from '@/ui/export'
import { useModalDialog } from '@/ui/useModalDialog'

export default function GifDialog(props: {
  open: boolean
  fond: FondGif
  onOpenChange: (value: boolean) => void
  onFondChange: (value: FondGif) => void
  onConfirm: () => void
}) {
  const box = useModalDialog(props.open)

  function confirm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    props.onConfirm()
    props.onOpenChange(false)
  }

  return (
    <dialog
      ref={box}
      className="dialogue m-auto w-80 rounded-2xl bg-white p-5 text-[var(--ink)] shadow-xl"
      aria-label={t('export.gifTitle')}
      onClose={() => props.onOpenChange(false)}
      onCancel={(event) => {
        event.preventDefault()
        props.onOpenChange(false)
      }}
    >
      <form className="flex flex-col gap-4" onSubmit={confirm}>
        <div className="flex flex-col gap-1">
          <h2 className="text-sm font-semibold">{t('export.gifTitle')}</h2>
          <p className="text-xs text-[var(--muted)]">{t('export.gifDetail')}</p>
        </div>
        <fieldset className="flex flex-col gap-1">
          <legend className="sr-only">{t('export.gifBackground')}</legend>
          {FONDS_GIF.map((choice, index) => (
            <label
              key={choice}
              className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm transition hover:bg-black/5"
            >
              <input
                type="radio"
                name="fond"
                value={choice}
                checked={choice === props.fond}
                autoFocus={index === 0}
                className="accent-[var(--ink)]"
                onChange={() => props.onFondChange(choice)}
              />
              <span className="flex flex-col">
                {t(`export.fond_${choice}`)}
                <span className="text-xs text-[var(--muted)]">{t(`export.fond_${choice}_aide`)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            className="h-8 cursor-pointer rounded-lg px-3 text-xs text-[var(--muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
            onClick={() => props.onOpenChange(false)}
          >
            {t('dialog.cancel')}
          </button>
          <button
            type="submit"
            className="h-8 cursor-pointer rounded-lg bg-[var(--ink)] px-3 text-xs text-[var(--paper)] transition hover:opacity-90 active:scale-95"
          >
            {t('export.gifConfirm')}
          </button>
        </div>
      </form>
    </dialog>
  )
}
