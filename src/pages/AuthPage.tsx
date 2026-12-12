import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Logo } from '../components/Logo'
import { buttonClass } from '../components/ui/button'
import { friendlyAuthError, MIN_PASSWORD_LENGTH, signIn, signUp } from '../features/auth/authApi'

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

const inputClass =
  'w-full rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-sm text-white placeholder:text-zinc-500 ' +
  'focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/30'

/**
 * Login and sign-up share one form. After a successful sign-in, <GuestOnly>
 * notices the new session and redirects to the app, so no navigate() is needed here.
 */
export function AuthPage({ mode }: { mode: Mode }) {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const text = copy[mode]
  const isSignup = mode === 'signup'

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError(null)
    setNotice(null)

    if (isSignup && name.trim().length === 0) {
      setError('Please enter your name.')
      return
    }
    if (isSignup && password.length < MIN_PASSWORD_LENGTH) {
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters.`)
      return
    }

    setSubmitting(true)
    try {
      if (isSignup) {
        const result = await signUp({ name, email, password })
        if (result === 'check-email') {
          setNotice('Account created. Check your inbox (and spam folder) for a confirmation link.')
        } else if (result === 'already-registered') {
          setError('An account with this email already exists. Log in instead.')
        }
        // 'signed-in': <GuestOnly> sees the new session and redirects to /app.
      } else {
        await signIn({ email, password })
      }
    } catch (err) {
      setError(friendlyAuthError(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center px-6 py-12">
      <div className="mb-8">
        <Logo />
      </div>

      <div className="w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-900/60 p-8 shadow-2xl">
        <h1 className="text-2xl font-bold text-white">{text.title}</h1>
        <p className="mt-1 text-sm text-zinc-400">{text.subtitle}</p>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
          {isSignup && (
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-zinc-300">Name</span>
              <input
                className={inputClass}
                type="text"
                autoComplete="name"
                maxLength={60}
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

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-zinc-300">Password</span>
            <input
              className={inputClass}
              type="password"
              autoComplete={isSignup ? 'new-password' : 'current-password'}
              value={password}
              onChange={e => setPassword(e.target.value)}
              placeholder={isSignup ? `At least ${MIN_PASSWORD_LENGTH} characters` : ''}
              required
            />
          </label>

          {error && (
            <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="rounded-lg bg-emerald-500/10 px-3 py-2 text-sm text-emerald-300">
              {notice}
            </p>
          )}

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
      </div>
    </main>
  )
}
