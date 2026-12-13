import { useState, type FormEvent } from 'react'
import { buttonClass } from '../../../components/ui/button'
import { inputClass } from '../../../components/ui/input'
import { setNewPassword } from '../authApi'
import { friendlyAuthError } from '../authErrors'
import { MIN_PASSWORD_LENGTH, validateNewPassword } from '../validation'
import { FormMessage } from './AuthLayout'

interface NewPasswordFormProps {
  submitLabel: string
  onSaved: () => void
  /** Start with the cursor in the first field (the reset page), or not (the profile page). */
  autoFocus?: boolean
  /** Stretch the button across the form (the narrow reset card) or size it to its label (the profile page). */
  fullWidthButton?: boolean
  className?: string
}

/** New password plus confirmation. Used after a reset code and on the profile page. */
export function NewPasswordForm({
  submitLabel,
  onSaved,
  autoFocus = false,
  fullWidthButton = false,
  className = 'mt-6 space-y-4',
}: NewPasswordFormProps) {
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const problem = validateNewPassword(password, confirmation)
    setError(problem)
    if (problem) return

    setSaving(true)
    try {
      await setNewPassword(password)
      setPassword('')
      setConfirmation('')
      onSaved()
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className={className} noValidate>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-zinc-300">New password</span>
        <input
          className={inputClass}
          type="password"
          autoComplete="new-password"
          autoFocus={autoFocus}
          value={password}
          onChange={e => setPassword(e.target.value)}
          placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
        />
      </label>

      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-zinc-300">Confirm new password</span>
        <input
          className={inputClass}
          type="password"
          autoComplete="new-password"
          value={confirmation}
          onChange={e => setConfirmation(e.target.value)}
        />
      </label>

      {error && <FormMessage tone="error">{error}</FormMessage>}

      <button type="submit" disabled={saving} className={buttonClass('primary', fullWidthButton ? 'w-full' : '')}>
        {saving ? 'Saving…' : submitLabel}
      </button>
    </form>
  )
}
