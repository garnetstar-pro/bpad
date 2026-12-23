import { useState } from 'react'
import { getKnownNoteCount } from './api'
import { deleteAccount } from './authApi'
import { useTranslation } from './i18n'
import { getUsername, isOfflineReadOnly } from './session'

// The last panel on the Account page. Nothing is deleted until the user opens
// it and enters the password.
export default function DeleteAccount() {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await deleteAccount(password)
      // A full load drops everything the tab still holds in memory.
      window.location.replace('/?deleted')
    } catch (err) {
      setError(err instanceof Error ? err.message : t('errors.deleteAccountFailed'))
      setBusy(false)
    }
  }

  return (
    <section className="account-panel">
      <h3 className="account-panel-title">{t('account.deleteTitle')}</h3>
      <div className="account-panel-body">
        {isOfflineReadOnly() ? (
          <div className="account-note">{t('account.deleteOffline')}</div>
        ) : !open ? (
          <>
            <div className="account-note">{t('account.deleteIntro')}</div>
            <button className="ghost-btn danger" type="button" onClick={() => setOpen(true)}>
              {t('account.deleteOpen')}
            </button>
          </>
        ) : (
          <form className="delete-account" onSubmit={submit}>
            <p>{t('account.deleteWhat', { count: getKnownNoteCount() ?? '—' })}</p>
            <a className="account-link" href="#backup">{t('account.deleteBackupFirst')}</a>
            <p className="account-note">{t('account.deleteStays')}</p>
            {/* Lets a password manager pick the right entry. */}
            <input type="text" name="username" autoComplete="username" value={getUsername() ?? ''} readOnly hidden />
            <input
              className="backup-input"
              type="password"
              name="password"
              autoComplete="current-password"
              aria-label={t('account.deletePassword')}
              placeholder={t('account.deletePassword')}
              value={password}
              disabled={busy}
              onChange={(e) => setPassword(e.target.value)}
            />
            {error && <div className="error-banner" role="alert">{error}</div>}
            <div className="delete-account-actions">
              <button className="ghost-btn danger is-armed" type="submit" disabled={busy || !password}>
                {busy ? t('account.deleteWorking') : t('account.deleteConfirm')}
              </button>
              <button
                className="ghost-btn"
                type="button"
                disabled={busy}
                onClick={() => {
                  setOpen(false)
                  setPassword('')
                  setError(null)
                }}
              >
                {t('account.deleteCancel')}
              </button>
            </div>
          </form>
        )}
      </div>
    </section>
  )
}
