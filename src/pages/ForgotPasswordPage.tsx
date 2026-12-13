import { useState, type FormEvent } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { FullPageLoader } from '../components/FullPageLoader'
import { buttonClass } from '../components/ui/button'
import { inputClass } from '../components/ui/input'
import { useAuth } from '../features/auth/AuthContext'
import { sendPasswordResetCode, verifyPasswordResetCode } from '../features/auth/authApi'
import { friendlyAuthError } from '../features/auth/authErrors'
import { AuthLayout, FormMessage } from '../features/auth/components/AuthLayout'
import { CodeForm } from '../features/auth/components/CodeForm'
import { NewPasswordForm } from '../features/auth/components/NewPasswordForm'
import { CODE_LENGTH, looksLikeEmail, normaliseEmail } from '../features/auth/validation'

type Step = { name: 'email' } | { name: 'code'; email: string } | { name: 'password' } | { name: 'done' }

/**
 * Forgot password, in three steps: email address, then the code we email them,
 * then a new password. A correct code logs the user in, so the last step is an
 * ordinary password change.
 */
export function ForgotPasswordPage() {
  const { user, loading } = useAuth()
  const [step, setStep] = useState<Step>({ name: 'email' })

  if (loading) return <FullPageLoader />
  // Someone already logged in has nothing to reset. Once the code is accepted the
  // user is logged in too, but by then the page is past the email step.
  if (user && step.name === 'email') return <Navigate to="/app" replace />

  switch (step.name) {
    case 'email':
      return <EmailStep onSent={email => setStep({ name: 'code', email })} />

    case 'code':
      return (
        <AuthLayout title="Check your email" subtitle="Enter the code to choose a new password.">
          <CodeForm
            intro={
              <>
                If <strong className="font-semibold text-white">{step.email}</strong> has a GD Arena account, we sent a{' '}
                {CODE_LENGTH}-digit code to it.
              </>
            }
            submitLabel="Continue"
            busyLabel="Checking…"
            justSent
            onVerify={async code => {
              await verifyPasswordResetCode(step.email, code)
              setStep({ name: 'password' })
            }}
            onResend={() => sendPasswordResetCode(step.email)}
            backLabel="Use a different email"
            onBack={() => setStep({ name: 'email' })}
          />
        </AuthLayout>
      )

    case 'password':
      return (
        <AuthLayout title="Choose a new password" subtitle="Code accepted. Pick a password you haven't used here before.">
          <NewPasswordForm submitLabel="Save new password" autoFocus fullWidthButton onSaved={() => setStep({ name: 'done' })} />
        </AuthLayout>
      )

    case 'done':
      return (
        <AuthLayout title="Password changed" subtitle="You're logged in with your new password, and logged out everywhere else.">
          <Link to="/app" className={buttonClass('primary', 'mt-6 w-full')}>
            Go to your dashboard
          </Link>
        </AuthLayout>
      )
  }
}

function EmailStep({ onSent }: { onSent: (email: string) => void }) {
  // The login page passes along whatever was typed in its email field.
  const location = useLocation()
  const [email, setEmail] = useState((location.state as { email?: string } | null)?.email ?? '')
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanEmail = normaliseEmail(email)
    if (!looksLikeEmail(cleanEmail)) {
      setError('Please enter a valid email address.')
      return
    }

    setError(null)
    setSending(true)
    try {
      await sendPasswordResetCode(cleanEmail)
      onSent(cleanEmail)
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setSending(false)
    }
  }

  return (
    <AuthLayout
      title="Reset your password"
      subtitle={`Enter the email you signed up with and we'll send you a ${CODE_LENGTH}-digit code.`}
    >
      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <label className="block space-y-1.5">
          <span className="text-sm font-medium text-zinc-300">Email</span>
          <input
            className={inputClass}
            type="email"
            autoComplete="email"
            value={email}
            onChange={e => setEmail(e.target.value)}
            placeholder="you@example.com"
            required
          />
        </label>

        {error && <FormMessage tone="error">{error}</FormMessage>}

        <button type="submit" disabled={sending} className={buttonClass('primary', 'w-full')}>
          {sending ? 'Sending…' : 'Send code'}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-zinc-400">
        Remembered it?{' '}
        <Link to="/login" className="font-semibold text-violet-300 hover:text-violet-200">
          Log in
        </Link>
      </p>
    </AuthLayout>
  )
}
