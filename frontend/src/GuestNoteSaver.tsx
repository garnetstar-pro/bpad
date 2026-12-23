import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { createNote } from './api'
import { getGuestNote, hasGuestNote, saveGuestNote, takeSavedNoteId } from './guestNote'
import { useTranslation } from './i18n'

// Brings the note written on the landing page into the account after logging in
// and opens it. Sign-up has usually stored it already; then it is only opened.
export default function GuestNoteSaver() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const save = async () => {
    setBusy(true)
    try {
      await saveGuestNote(createNote)
      setError(null)
      const id = takeSavedNoteId()
      if (id) navigate(`/notes/${id}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : t('editor.saveFailed'))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    void save()
    // Once per login; after that only the button tries again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!error || !hasGuestNote()) return null
  return (
    <div className="error-banner guest-unsaved" role="alert">
      <p>{t('guest.notSaved')} {error}</p>
      <pre>{getGuestNote()}</pre>
      <button className="ghost-btn" type="button" disabled={busy} onClick={() => void save()}>{t('guest.retry')}</button>{' '}
      <button className="ghost-btn" type="button" onClick={() => void navigator.clipboard?.writeText(getGuestNote())}>
        {t('auth.copy')}
      </button>
    </div>
  )
}
