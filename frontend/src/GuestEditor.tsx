import { useEffect, useRef, useState, useSyncExternalStore, type ClipboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'
import BpadMark from './BpadMark'
import { markdownComponents, markdownPlugins, bpadUrlTransform } from './markdown'
import { useTranslation } from './i18n'
import { canAutofocus } from './device'
import { fitsInNote, getGuestNote, hasGuestNote, setGuestNote, subscribeGuestNote } from './guestNote'

// What to type and how it comes out, for visitors who don't know Markdown.
const HELP = [
  ['# ', 'heading'],
  ['**', 'bold', '**'],
  ['- ', 'list'],
  ['- [ ] ', 'todo'],
  ['[', 'link', '](https://…)'],
]

// The editor on the landing page. Separate from Editor.tsx, which is built
// around an account: tags, encrypted drafts and image uploads. It looks like a
// plain desktop notepad window, under bpad's own name and mark.
export default function GuestEditor({ onSave }: { onSave: () => void }) {
  const { t } = useTranslation()
  const text = useSyncExternalStore(subscribeGuestNote, getGuestNote)
  const [preview, setPreview] = useState(false)
  const [help, setHelp] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const [caret, setCaret] = useState(0)
  const [maximized, setMaximized] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)

  // Ready to type, without scrolling the headline away on a small screen.
  useEffect(() => {
    if (canAutofocus()) textarea.current?.focus({ preventScroll: true })
  }, [])

  // While the window covers the page, Escape restores it and the keyboard must
  // not reach the links hidden underneath.
  useEffect(() => {
    if (!maximized) return
    const covered: Element[] = []
    for (let el: Element | null = root.current; el && !el.matches('.landing'); el = el.parentElement) {
      covered.push(...Array.from(el.parentElement?.children ?? []).filter((c) => c !== el && !c.hasAttribute('inert')))
    }
    covered.forEach((el) => el.setAttribute('inert', ''))
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) setMaximized(false)
    }
    window.addEventListener('keydown', onKey)
    return () => {
      covered.forEach((el) => el.removeAttribute('inert'))
      window.removeEventListener('keydown', onKey)
    }
  }, [maximized])

  const before = text.slice(0, caret).split('\n')

  const save = () => {
    if (!hasGuestNote()) {
      setPreview(false)
      textarea.current?.focus()
    } else if (fitsInNote(text)) {
      onSave()
    } else {
      setMessage(t('guest.tooLong'))
    }
  }

  const onPaste = (e: ClipboardEvent) => {
    const items = Array.from(e.clipboardData.items)
    // Copied from Word or a web page, text often comes with a picture of itself.
    if (items.some((i) => i.type === 'text/plain')) return
    if (!items.some((i) => i.type.startsWith('image/'))) return
    e.preventDefault()
    setMessage(t('guest.noImages'))
  }

  return (
    <div className={maximized ? 'guest guest-max' : 'guest'} ref={root}>
      <div className="guest-window">
        <div className="guest-title">
          <BpadMark size={18} />
          <span className="guest-name">{text && '*'}{t('guest.windowTitle')}</span>
          {/* Minimize and close are part of the picture: they never touch the
              text, they only leave the maximized window. */}
          <span className="guest-control" aria-hidden="true" onClick={() => setMaximized(false)}>
            <svg viewBox="0 0 10 10"><path d="M0 5.5h10" /></svg>
          </span>
          <button
            type="button"
            className="guest-control"
            aria-label={t(maximized ? 'guest.restore' : 'guest.maximize')}
            title={t(maximized ? 'guest.restore' : 'guest.maximize')}
            onClick={() => {
              setMaximized(!maximized)
              if (canAutofocus()) textarea.current?.focus({ preventScroll: true })
            }}
          >
            <svg viewBox="0 0 10 10">
              <path d={maximized ? 'M.5 2.5h7v7h-7zM2.5 2.5v-2h7v7h-2' : 'M.5.5h9v9h-9z'} />
            </svg>
          </button>
          <span className="guest-control" aria-hidden="true" onClick={() => setMaximized(false)}>
            <svg viewBox="0 0 10 10"><path d="M0 0l10 10M10 0L0 10" /></svg>
          </span>
        </div>
        <div className="guest-bar">
          <button type="button" aria-pressed={!preview} onClick={() => setPreview(false)}>{t('editor.write')}</button>
          <button type="button" aria-pressed={preview} onClick={() => setPreview(true)}>{t('editor.preview')}</button>
          <button type="button" aria-expanded={help} aria-controls="guest-help" onClick={() => setHelp(!help)}>
            {t('guest.help')}
          </button>
          <button
            type="button"
            className="guest-clear"
            disabled={!text}
            onClick={() => {
              setGuestNote('')
              setMessage(null)
              setPreview(false)
            }}
          >
            {t('guest.clear')}
          </button>
        </div>
        {preview ? (
          <div className="guest-page markdown-body">
            {hasGuestNote() ? (
              <ReactMarkdown remarkPlugins={markdownPlugins} components={markdownComponents} urlTransform={bpadUrlTransform}>
                {text}
              </ReactMarkdown>
            ) : (
              <p>{t('editor.nothingToPreview')}</p>
            )}
          </div>
        ) : (
          <textarea
            ref={textarea}
            className="guest-page"
            aria-label={t('guest.label')}
            placeholder={t('guest.placeholder')}
            value={text}
            onChange={(e) => {
              setGuestNote(e.target.value)
              setCaret(e.target.selectionStart)
              setMessage(null)
            }}
            onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
            onPaste={onPaste}
            onKeyDown={(e) => {
              if (e.key !== 'Enter' || !(e.ctrlKey || e.metaKey)) return
              e.preventDefault()
              save()
            }}
          />
        )}
        {help && (
          <div className="guest-help" id="guest-help">
            <p>{t('guest.helpIntro')}</p>
            <dl>
              {HELP.map(([before, name, after = '']) => (
                <div key={name}>
                  <dt><code>{before}{t(`guest.helpSample.${name}`)}{after}</code></dt>
                  <dd>{t(`guest.helpResult.${name}`)}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        {message && <p className="guest-message" role="alert">{message}</p>}
        <div className="guest-status">
          <span>{t('guest.unsaved')}</span>
          <span>{t('guest.length', { count: text.length })}</span>
          <span>{t('guest.position', { line: before.length, col: before[before.length - 1].length + 1 })}</span>
        </div>
      </div>
      <div className="guest-foot">
        <p>{t('guest.where')}</p>
        <button className="landing-primary" onClick={save} type="button">{t('guest.save')}</button>
      </div>
    </div>
  )
}
