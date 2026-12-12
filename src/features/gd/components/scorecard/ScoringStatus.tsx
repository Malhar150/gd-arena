import { buttonClass } from '../../../../components/ui/button'
import type { ScorecardState } from '../../useScorecard'

/** What the page shows while the scorecard is loading or being judged, or if judging failed. */
export function ScoringStatus({ state, onRetry }: { state: Exclude<ScorecardState, { status: 'ready' }>; onRetry: () => void }) {
  if (state.status === 'failed') {
    return (
      <section role="alert" className="rounded-3xl border border-rose-400/20 bg-rose-500/[0.06] p-6">
        <h2 className="text-lg font-semibold text-white">Your scorecard isn't ready</h2>
        <p className="mt-2 text-zinc-300">{state.message}</p>
        <button type="button" onClick={onRetry} className={buttonClass('primary', 'mt-4')}>
          Try again
        </button>
      </section>
    )
  }

  const message =
    state.status === 'loading'
      ? 'Loading your scorecard…'
      : state.retryInSeconds !== null
        ? `The panel is thinking… (the free AI quota is busy, trying again in about ${state.retryInSeconds} s)`
        : 'The panel is reviewing your GD. This usually takes under ten seconds.'

  return (
    <section aria-busy="true" className="rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:p-8">
      <div className="flex items-center gap-6">
        <div className="h-24 w-24 shrink-0 rounded-full border-[10px] border-white/10 border-t-violet-400 motion-safe:animate-spin" />
        <div className="min-w-0 flex-1">
          <p role="status" className="text-zinc-200">
            {message}
          </p>
          <div className="mt-4 space-y-2" aria-hidden="true">
            <div className="h-3 w-3/4 rounded bg-white/10 motion-safe:animate-pulse" />
            <div className="h-3 w-1/2 rounded bg-white/10 motion-safe:animate-pulse" />
          </div>
        </div>
      </div>
    </section>
  )
}
