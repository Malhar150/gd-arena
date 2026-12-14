import { useMemo } from 'react'
import { Link } from 'react-router'
import { AppHeader } from '../components/AppHeader'
import SpotlightCard from '../components/reactbits/SpotlightCard'
import { buttonClass } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'
import { GdHistory } from '../features/dashboard/components/GdHistory'
import { ScoreTrendChart } from '../features/dashboard/components/ScoreTrendChart'
import { StatTiles } from '../features/dashboard/components/StatTiles'
import { CHART_GDS, summarise, type DashboardStats } from '../features/dashboard/stats'
import { useHistory } from '../features/dashboard/useHistory'
import { GdAllowanceNote } from '../features/gd/components/GdAllowanceNote'
import { useGdAllowance } from '../features/gd/useGdAllowance'
import { useProfile } from '../features/profile/useProfile'

/**
 * Signed-in home: your numbers, your score over time and every GD you have done. Row Level Security
 * means the history query can only ever return the signed-in user's own GDs.
 */
export function DashboardPage() {
  const { user } = useAuth()
  const { profile, loading, error } = useProfile(user?.id)
  const { state: history, retry } = useHistory()
  const stats = useMemo(() => (history.status === 'ready' ? summarise(history.history) : null), [history])
  const { state: allowance, now, reload: reloadAllowance, canStart } = useGdAllowance()

  return (
    <div className="min-h-screen">
      <AppHeader displayName={profile?.display_name} />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">
              {loading ? 'Loading…' : `Hi ${profile?.display_name ?? 'there'} 👋`}
            </h1>
            {error && (
              <p role="alert" className="mt-2 text-sm text-red-300">
                {error}
              </p>
            )}
            <p className="mt-2 text-zinc-400">Ready for your next group discussion?</p>
          </div>
          <div className="flex w-full flex-col items-start gap-3 sm:w-auto sm:items-end">
            <StartGdButton canStart={canStart} />
            <GdAllowanceNote state={allowance} now={now} onRetry={reloadAllowance} className="max-w-sm" />
          </div>
        </div>

        {history.status === 'loading' && <p className="mt-12 text-zinc-400">Loading your GDs…</p>}

        {history.status === 'error' && (
          <div role="alert" className="mt-12 rounded-2xl border border-red-400/20 bg-red-500/5 p-6">
            <p className="text-red-200">Could not load your GDs. Check your connection and try again.</p>
            <button type="button" onClick={retry} className={buttonClass('secondary', 'mt-4')}>
              Try again
            </button>
          </div>
        )}

        {history.status === 'ready' && stats && history.history.length === 0 && <FirstGd canStart={canStart} />}

        {history.status === 'ready' && stats && history.history.length > 0 && (
          <div className="mt-10 grid grid-cols-1 gap-10">
            <StatTiles stats={stats} />
            <ScoreTrend stats={stats} />
            <GdHistory history={history.history} />
          </div>
        )}
      </main>
    </div>
  )
}

function ScoreTrend({ stats }: { stats: DashboardStats }) {
  const gds = stats.scored.slice(-CHART_GDS)
  return (
    <section aria-labelledby="trend-heading" className="rounded-2xl border border-white/10 bg-[#101013] p-5 sm:p-6">
      <h2 id="trend-heading" className="text-lg font-semibold text-white">
        Your overall score
      </h2>
      {gds.length >= 2 ? (
        <>
          <p className="mt-1 text-sm text-zinc-400">
            Your last {gds.length} scored GDs, oldest to newest. The dashed line is your average across them.
          </p>
          <div className="mt-6">
            <ScoreTrendChart gds={gds} />
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm text-zinc-400">
          {gds.length === 1
            ? `One scored GD so far (${gds[0].overallScore}/100). Finish another and your trend appears here.`
            : 'Your scores appear here once a GD has been scored.'}
        </p>
      )}
    </section>
  )
}

/** A brand-new account: nothing to show yet, so explain what this page will become. */
function FirstGd({ canStart }: { canStart: boolean }) {
  return (
    <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2">
      <SpotlightCard className="p-8" spotlightColor="rgba(139, 92, 246, 0.25)">
        <h2 className="text-xl font-semibold text-white">Start your first GD</h2>
        <p className="mt-2 text-sm text-zinc-400">
          Pick a topic, a length and a difficulty, then hold your own against five AI panellists.
        </p>
        <StartGdButton canStart={canStart} className="mt-6" />
      </SpotlightCard>

      <SpotlightCard className="p-8" spotlightColor="rgba(6, 182, 212, 0.25)">
        <h2 className="text-xl font-semibold text-white">What shows up here</h2>
        <ul className="mt-3 grid gap-2 text-sm text-zinc-400">
          <li>Your score after every GD, and how it changes over time.</li>
          <li>The skill to work on next, based on your recent GDs.</li>
          <li>Every past GD, with its scorecard and full transcript.</li>
        </ul>
      </SpotlightCard>
    </div>
  )
}

function StartGdButton({ canStart, className = '' }: { canStart: boolean; className?: string }) {
  if (!canStart) {
    return (
      <button type="button" disabled className={buttonClass('primary', className)}>
        Start a GD →
      </button>
    )
  }
  return (
    <Link to="/app/gd/new" className={buttonClass('primary', className)}>
      Start a GD →
    </Link>
  )
}
