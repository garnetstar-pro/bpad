import { useEffect, useRef, useState, useSyncExternalStore, type ClipboardEvent } from 'react'
import ReactMarkdown from 'react-markdown'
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
// around an account: tags, encrypted drafts and image uploads.
export default function GuestEditor({ onSave }: { onSave: () => void }) {
  const { t } = useTranslation()
  const text = useSyncExternalStore(subscribeGuestNote, getGuestNote)
  const [preview, setPreview] = useState(false)
  const [help, setHelp] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const textarea = useRef<HTMLTextAreaElement>(null)

  // Ready to type, without scrolling the headline away on a small screen.
  useEffect(() => {
    if (canAutofocus()) textarea.current?.focus({ preventScroll: true })
  }, [])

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
    <div className="guest">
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
            setMessage(null)
          }}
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
      <div className="guest-foot">
        <p>{t('guest.where')}</p>
        <button className="landing-primary" onClick={save} type="button">{t('guest.save')}</button>
      </div>
    </div>
  )
}
