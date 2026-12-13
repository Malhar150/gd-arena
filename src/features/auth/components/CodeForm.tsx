import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { buttonClass } from '../../../components/ui/button'
import { friendlyAuthError, retryAfterSeconds } from '../authErrors'
import { useCountdown } from '../useCountdown'
import { CODE_LENGTH, isValidCode, MAX_CODE_LENGTH, normaliseCode, RESEND_COOLDOWN_SECONDS } from '../validation'
import { FormMessage } from './AuthLayout'

const codeInputClass =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-center font-mono text-2xl tracking-[0.4em] text-white ' +
  'focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/30'

interface CodeFormProps {
  /** Says where the code went, e.g. "We sent a 6-digit code to you@example.com." */
  intro: ReactNode
  submitLabel: string
  busyLabel: string
  /** Throws a Supabase error if the code is wrong or expired. */
  onVerify: (code: string) => Promise<void>
  onResend: () => Promise<void>
  /** True if an email went out a moment ago, so "Send a new code" starts on its cooldown. */
  justSent: boolean
  backLabel: string
  onBack: () => void
}

/** The "enter the code from your email" step, shared by sign-up confirmation and password reset. */
export function CodeForm({ intro, submitLabel, busyLabel, onVerify, onResend, justSent, backLabel, onBack }: CodeFormProps) {
  const inputId = useId()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null)
  const [cooldown, setCooldown] = useCountdown(justSent ? RESEND_COOLDOWN_SECONDS : 0)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setNotice(null)
    if (!isValidCode(code)) {
      setError(`Enter the ${CODE_LENGTH}-digit code from the email.`)
      return
    }

    setBusy('verify')
    try {
      await onVerify(code)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setBusy(null)
    }
  }

  async function handleResend() {
    setError(null)
    setNotice(null)
    setBusy('resend')
    try {
      await onResend()
      setCode('')
      setNotice('New code sent. Use the code in the newest email.')
      setCooldown(RESEND_COOLDOWN_SECONDS)
    } catch (err) {
      setError(friendlyAuthError(err))
      setCooldown(retryAfterSeconds(err) ?? 0)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <p className="text-sm leading-relaxed text-zinc-300">{intro}</p>

        <div className="space-y-1.5">
          <label htmlFor={inputId} className="text-sm font-medium text-zinc-300">
            Code
          </label>
          <input
            id={inputId}
            className={codeInputClass}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            // A code screen has one job, so the cursor starts in the field.
            autoFocus
            maxLength={MAX_CODE_LENGTH}
            value={code}
            onChange={e => setCode(normaliseCode(e.target.value))}
          />
        </div>

        {error && <FormMessage tone="error">{error}</FormMessage>}
        {notice && <FormMessage tone="success">{notice}</FormMessage>}

        <button type="submit" disabled={busy !== null} className={buttonClass('primary', 'w-full')}>
          {busy === 'verify' ? busyLabel : submitLabel}
        </button>
      </form>

      <div className="mt-4 flex flex-col items-start gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
        <button type="button" onClick={onBack} className="text-zinc-400 hover:text-white">
          {backLabel}
        </button>
        <button
          type="button"
          onClick={handleResend}
          disabled={busy !== null || cooldown > 0}
          className="font-semibold text-violet-300 hover:text-violet-200 disabled:cursor-not-allowed disabled:font-normal disabled:text-zinc-500"
        >
          {busy === 'resend' ? 'Sending…' : cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
        </button>
      </div>

      <p className="mt-4 text-xs leading-relaxed text-zinc-500">
        Can't find the email? Check your spam folder. Codes expire after 1 hour and work once.
      </p>
    </>
  )
}
