import BpadMark from './BpadMark'
import { useTranslation } from './i18n'
import './WindowTitle.css'

// Title bar of the notepad look, shared by the landing page editor and the
// notes view.
export default function WindowTitle({
  title,
  maximized,
  onMaximize,
}: {
  title: string
  maximized: boolean
  onMaximize: (on: boolean) => void
}) {
  const { t } = useTranslation()
  const label = t(maximized ? 'window.restore' : 'window.maximize')
  return (
    <div className={maximized ? 'window-title is-max' : 'window-title'}>
      <BpadMark size={18} />
      <span className="window-name">{title}</span>
      {/* Minimize and close are part of the picture: they never touch the
          text, they only leave the maximized window. */}
      <span className="window-control" aria-hidden="true" onClick={() => onMaximize(false)}>
        <svg viewBox="0 0 10 10"><path d="M0 5.5h10" /></svg>
      </span>
      <button type="button" className="window-control" aria-label={label} title={label} onClick={() => onMaximize(!maximized)}>
        <svg viewBox="0 0 10 10">
          <path d={maximized ? 'M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2' : 'M.5.5h9v9h-9z'} />
        </svg>
      </button>
      <span className="window-control" aria-hidden="true" onClick={() => onMaximize(false)}>
        <svg viewBox="0 0 10 10"><path d="M0 0l10 10M10 0L0 10" /></svg>
      </span>
    </div>
  )
}
