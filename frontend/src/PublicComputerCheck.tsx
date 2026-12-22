import { useTranslation } from './i18n'

export default function PublicComputerCheck({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <>
      <label className="auth-check">
        <input
          type="checkbox"
          name="public-computer"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          disabled={disabled}
        />
        {t('auth.publicComputer')}
      </label>
      {checked && <p className="auth-check-hint">{t('auth.publicComputerHint')}</p>}
    </>
  )
}
