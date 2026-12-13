import { useState } from 'react'
import { Link } from 'react-router'
import { overallBand } from '../../gd/components/scorecard/bands'
import { DIFFICULTY_LABELS, formatDateTime } from '../../gd/format'
import type { GdHistoryItem } from '../../gd/gdApi'

/** Rows shown before "Show all". */
const FIRST_ROWS = 10

/**
 * Every GD, newest first. A finished GD opens its scorecard and transcript; an unfinished one opens the
 * room again so you can carry on. This list is also the table view of the score chart above it.
 */
export function GdHistory({ history }: { history: readonly GdHistoryItem[] }) {
  const [showAll, setShowAll] = useState(false)
  const rows = showAll ? history : history.slice(0, FIRST_ROWS)

  return (
    <section aria-labelledby="history-heading">
      <h2 id="history-heading" className="text-lg font-semibold text-white">
        Your GDs
      </h2>
      <ul className="mt-4 divide-y divide-white/5 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03]">
        {rows.map(gd => (
          <li key={gd.id}>
            <HistoryRow gd={gd} />
          </li>
        ))}
      </ul>
      {history.length > FIRST_ROWS && (
        <button
          type="button"
          onClick={() => setShowAll(value => !value)}
          className="mt-3 text-sm text-zinc-400 underline-offset-4 hover:text-white hover:underline"
        >
          {showAll ? 'Show fewer' : `Show all ${history.length} GDs`}
        </button>
      )}
    </section>
  )
}

function HistoryRow({ gd }: { gd: GdHistoryItem }) {
  const live = gd.status === 'live'
  return (
    <Link
      to={live ? `/app/gd/${gd.id}` : `/app/gd/${gd.id}/results`}
      className="flex items-center gap-4 px-4 py-3.5 transition-colors hover:bg-white/[0.04] focus-visible:bg-white/[0.06] focus-visible:outline-none sm:px-5"
    >
      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-medium text-white">{gd.topic}</p>
        <p className="mt-0.5 text-sm text-zinc-400">
          {formatDateTime(gd.startedAt)} · {DIFFICULTY_LABELS[gd.difficulty]} · {gd.durationMinutes} min
          {gd.endReason === 'user_ended' && ' · ended early'}
        </p>
      </div>
      <Outcome gd={gd} />
    </Link>
  )
}

function Outcome({ gd }: { gd: GdHistoryItem }) {
  if (gd.status === 'live') return <span className="shrink-0 text-sm font-medium text-amber-300">Unfinished · Resume →</span>
  if (gd.overallScore === null) return <span className="shrink-0 text-sm text-zinc-400">No score yet →</span>

  const band = overallBand(gd.overallScore)
  return (
    <span className="w-24 shrink-0 text-right">
      <span className={`block text-xl font-semibold ${band.textClass}`}>
        {gd.overallScore}
        <span className="sr-only"> out of 100</span>
      </span>
      <span className="block text-xs text-zinc-500">{band.label}</span>
    </span>
  )
}
