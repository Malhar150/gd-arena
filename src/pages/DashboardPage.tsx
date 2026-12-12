import { Link } from 'react-router'
import { AppHeader } from '../components/AppHeader'
import SpotlightCard from '../components/reactbits/SpotlightCard'
import { buttonClass } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'
import { useProfile } from '../features/profile/useProfile'

/**
 * Signed-in home: a greeting (from the `profiles` table, through Row Level Security) and the way
 * into a new GD. The history list and score chart arrive in phase 4.
 */
export function DashboardPage() {
  const { user } = useAuth()
  const { profile, loading, error } = useProfile(user?.id)

  return (
    <div className="min-h-screen">
      <AppHeader displayName={profile?.display_name} />

      <main className="mx-auto max-w-6xl px-6 py-12">
        <h1 className="text-3xl font-bold text-white">
          {loading ? 'Loading…' : `Hi ${profile?.display_name ?? 'there'} 👋`}
        </h1>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-300">
            {error}
          </p>
        )}
        <p className="mt-2 text-zinc-400">Ready for your next group discussion?</p>

        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <SpotlightCard className="p-8" spotlightColor="rgba(139, 92, 246, 0.25)">
            <h2 className="text-xl font-semibold text-white">Start a GD</h2>
            <p className="mt-2 text-sm text-zinc-400">
              Pick a topic, a duration and a difficulty, then face the panel.
            </p>
            <Link to="/app/gd/new" className={buttonClass('primary', 'mt-6')}>
              Start a GD →
            </Link>
          </SpotlightCard>

          <SpotlightCard className="p-8" spotlightColor="rgba(6, 182, 212, 0.25)">
            <h2 className="text-xl font-semibold text-white">Your past GDs</h2>
            <p className="mt-2 text-sm text-zinc-400">No discussions yet. Your scorecards will show up here.</p>
          </SpotlightCard>
        </div>
      </main>
    </div>
  )
}
