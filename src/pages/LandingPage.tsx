import { Link } from 'react-router'
import { Logo } from '../components/Logo'
import Aurora from '../components/reactbits/Aurora'
import BlurText from '../components/reactbits/BlurText'
import { buttonClass } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'

const HEADLINE = 'Win the group discussion before you walk in.'

/**
 * Temporary landing page for phase 1. The full animated hero is built in phase 4.
 */
export function LandingPage() {
  const { user } = useAuth()

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-0 opacity-70">
        <Aurora colorStops={['#4f46e5', '#a855f7', '#06b6d4']} amplitude={1.1} blend={0.55} speed={0.6} />
      </div>

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Link to="/app" className={buttonClass('primary')}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className={buttonClass('ghost')}>
                Log in
              </Link>
              <Link to="/signup" className={buttonClass('primary')}>
                Sign up
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative z-10 mx-auto flex max-w-4xl flex-col items-center px-6 pt-32 pb-24 text-center">
        <p className="mb-6 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium tracking-wide text-zinc-300 uppercase">
          Placement GD practice · 5 AI panelists
        </p>

        {/* Screen readers get a plain heading; the animated copy is decorative. */}
        <h1 className="sr-only">{HEADLINE}</h1>
        <div aria-hidden="true">
          <BlurText
            text={HEADLINE}
            delay={120}
            animateBy="words"
            direction="top"
            trigger="load"
            className="justify-center text-5xl leading-tight font-extrabold tracking-tight text-white md:text-6xl"
          />
        </div>

        <p className="mt-6 max-w-2xl text-lg text-zinc-300">
          Debate a moderator, a challenger, a data nerd, a quiet thinker and a tangent machine. Then get an honest
          scorecard that quotes what you actually said.
        </p>

        <div className="mt-10 flex flex-wrap justify-center gap-3">
          <Link to={user ? '/app' : '/signup'} className={buttonClass('primary', 'px-7 py-3 text-base')}>
            Start practising
          </Link>
          {!user && (
            <Link to="/login" className={buttonClass('secondary', 'px-7 py-3 text-base')}>
              I have an account
            </Link>
          )}
        </div>
      </main>
    </div>
  )
}
