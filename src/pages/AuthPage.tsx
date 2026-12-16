import { useId, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { buttonClass } from '../components/ui/button'
import { inputClass } from '../components/ui/input'
import { resendSignupCode, signIn, signUp, verifySignupCode } from '../features/auth/authApi'
import { friendlyAuthError, hasAuthErrorCode } from '../features/auth/authErrors'
import { AuthLayout, FormMessage } from '../features/auth/components/AuthLayout'
import { CodeForm } from '../features/auth/components/CodeForm'
import { CODE_LENGTH, MIN_PASSWORD_LENGTH, normaliseEmail, validateNewPassword } from '../features/auth/validation'
import { MAX_NAME_LENGTH, validateDisplayName } from '../features/profile/useProfile'

type Mode = 'login' | 'signup'

const copy: Record<Mode, { title: string; subtitle: string; submit: string; busy: string }> = {
  login: {
    title: 'Welcome back',
    subtitle: 'Log in to continue practising.',
    submit: 'Log in',
    busy: 'Logging in…',
  },
  signup: {
    title: 'Create your account',
    subtitle: 'Practise group discussions against an AI panel.',
    submit: 'Sign up',
    busy: 'Creating account…',
  },
}

/** An account waiting for the code from its confirmation email. */
interface PendingConfirmation {
  email: string
  /**
   * 'signed-up': we just emailed the code (not used while sign-up skips email).
   * 'unconfirmed': they tried to log in before confirming.
   */
  reason: 'signed-up' | 'unconfirmed'
}

/**
 * Login and sign-up share one form. New accounts are logged in straight away (see signUp).
 * Older accounts that never confirmed their email are asked for the code from their sign-up
 * email when they log in. After a successful sign-in, <GuestOnly> notices the new session and
 * redirects to the app, so no navigate() is needed here.
 */
export function AuthPage({ mode }: { mode: Mode }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [pending, setPending] = useState<PendingConfirmation | null>(null)
  const passwordId = useId()

  const text = copy[mode]
  const isSignup = mode === 'signup'

  if (pending) {
    return <ConfirmEmail pending={pending} onBack={() => setPending(null)} />
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)

    const problem = isSignup ? (validateDisplayName(name) ?? validateNewPassword(password)) : null
    if (problem) {
      setError(problem)
      return
    }

    const cleanEmail = normaliseEmail(email)
    setSubmitting(true)
    try {
      if (isSignup) {
        const result = await signUp({ name, email: cleanEmail, password })
        if (result === 'already-registered') setError('An account with this email already exists. Log in instead.')
        // 'signed-in': <GuestOnly> sees the new session and redirects to /app.
      } else {
        await signIn({ email: cleanEmail, password })
      }
    } catch (err) {
      if (hasAuthErrorCode(err, 'email_not_confirmed')) {
        setPending({ email: cleanEmail, reason: 'unconfirmed' })
      } else {
        setError(friendlyAuthError(err))
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <AuthLayout title={text.title} subtitle={text.subtitle}>
      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        {isSignup && (
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-zinc-300">Name</span>
            <input
              className={inputClass}
              type="text"
              autoComplete="name"
              maxLength={MAX_NAME_LENGTH}
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="What should the panel call you?"
              required
            />
          </label>
        )}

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

        <div className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor={passwordId} className="text-sm font-medium text-zinc-300">
              Password
            </label>
            {!isSignup && (
              <Link
                to="/forgot-password"
                state={{ email: normaliseEmail(email) }}
                className="text-sm text-violet-300 hover:text-violet-200"
              >
                Forgot password?
              </Link>
            )}
          </div>
          <input
            id={passwordId}
            className={inputClass}
            type="password"
            autoComplete={isSignup ? 'new-password' : 'current-password'}
            value={password}
            onChange={e => setPassword(e.target.value)}
            placeholder={isSignup ? `At least ${MIN_PASSWORD_LENGTH} characters` : ''}
            required
          />
        </div>

        {error && <FormMessage tone="error">{error}</FormMessage>}

        <button type="submit" disabled={submitting} className={buttonClass('primary', 'w-full')}>
          {submitting ? text.busy : text.submit}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-zinc-400">
        {isSignup ? 'Already have an account? ' : 'New to GD Arena? '}
        <Link to={isSignup ? '/login' : '/signup'} className="font-semibold text-violet-300 hover:text-violet-200">
          {isSignup ? 'Log in' : 'Create an account'}
        </Link>
      </p>
    </AuthLayout>
  )
}

/** "Enter the code we emailed you". A correct code confirms the account and logs the user in. */
function ConfirmEmail({ pending, onBack }: { pending: PendingConfirmation; onBack: () => void }) {
  const address = <strong className="font-semibold text-white">{pending.email}</strong>
  const justSignedUp = pending.reason === 'signed-up'

  return (
    <AuthLayout title="Confirm your email" subtitle="One last step before your first GD.">
      <CodeForm
        intro={
          justSignedUp ? (
            <>
              We sent a {CODE_LENGTH}-digit code to {address}. Enter it to finish creating your account.
            </>
          ) : (
            <>
              {address} isn't confirmed yet. Enter the code from your sign-up email, or send a new one.
            </>
          )
        }
        submitLabel="Confirm email"
        busyLabel="Confirming…"
        justSent={justSignedUp}
        onVerify={code => verifySignupCode(pending.email, code)}
        onResend={() => resendSignupCode(pending.email)}
        backLabel={justSignedUp ? 'Use a different email' : 'Back to log in'}
        onBack={onBack}
      />
    </AuthLayout>
  )
}
