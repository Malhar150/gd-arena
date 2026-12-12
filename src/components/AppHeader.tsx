import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../features/auth/AuthContext'
import { Logo } from './Logo'
import { buttonClass } from './ui/button'

/** Top bar for signed-in pages: logo, a link to the user's profile, and a log-out button. */
export function AppHeader({ displayName }: { displayName?: string }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [signingOut, setSigningOut] = useState(false)

  const label = displayName ?? user?.email ?? ''
  const initial = label.charAt(0).toUpperCase()

  async function handleSignOut() {
    setSigningOut(true)
    try {
      await signOut()
      navigate('/', { replace: true })
    } finally {
      setSigningOut(false)
    }
  }

  return (
    <header className="border-b border-white/10 bg-zinc-950/80 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
        <Logo to="/app" />
        <div className="flex items-center gap-3">
          <Link
            to="/app/profile"
            aria-label="Your profile"
            className="flex items-center gap-2 rounded-xl px-2 py-1.5 text-sm text-zinc-300 hover:bg-white/5 hover:text-white"
          >
            <span className="grid size-8 place-items-center rounded-full bg-white/10 font-semibold text-white" aria-hidden="true">
              {initial}
            </span>
            <span className="hidden max-w-40 truncate sm:inline">{label}</span>
          </Link>
          <button type="button" onClick={handleSignOut} disabled={signingOut} className={buttonClass('secondary')}>
            {signingOut ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      </div>
    </header>
  )
}
