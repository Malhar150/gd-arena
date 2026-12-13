import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { overallBand } from '../../gd/components/scorecard/bands'
import { formatShortDate } from '../../gd/format'
import { CATEGORY_LABELS } from '../../gd/scorecard'
import { RECENT_GDS, type DashboardStats } from '../stats'

/** The headline numbers: how much you have practised, how you are doing, and what to work on next. */
export function StatTiles({ stats }: { stats: DashboardStats }) {
  const { completed, lastPlayedAt, scored, recentAverage, change, best, focus } = stats
  const recentCount = Math.min(RECENT_GDS, scored.length)

  return (
    <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Tile label="GDs completed" value={completed}>
        {lastPlayedAt ? `Last one on ${formatShortDate(lastPlayedAt)}` : 'None finished yet'}
      </Tile>

      <Tile label={recentCount > 1 ? `Average, last ${recentCount} GDs` : 'Average score'} value={recentAverage ?? '–'}>
        {change !== null ? <Change by={change} /> : recentAverage !== null ? overallBand(recentAverage).label : 'No scored GDs yet'}
      </Tile>

      <Tile label="Best score" value={best?.overallScore ?? '–'}>
        {best ? (
          <Link to={`/app/gd/${best.id}/results`} className="line-clamp-1 hover:text-white hover:underline" title={best.topic}>
            {best.topic}
          </Link>
        ) : (
          'No scored GDs yet'
        )}
      </Tile>

      <Tile label="Focus area" value={focus ? CATEGORY_LABELS[focus.category] : '–'}>
        {focus
          ? `Your lowest, ${focus.average}/10 on average over your last ${plural(focus.gdCount, 'GD')}`
          : 'Shows up after your first scored GD'}
      </Tile>
    </dl>
  )
}

function Tile({ label, value, children }: { label: string; value: ReactNode; children: ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-5">
      <dt className="text-sm text-zinc-400">{label}</dt>
      <dd className="mt-2 text-3xl font-semibold text-white">{value}</dd>
      <dd className="mt-1 text-sm text-zinc-400">{children}</dd>
    </div>
  )
}

/** Up or down against the five GDs before: shown with an arrow and words, never colour alone. */
function Change({ by }: { by: number }) {
  if (by === 0) return <>Same as the {RECENT_GDS} GDs before</>
  const up = by > 0
  return (
    <span className={up ? 'text-emerald-300' : 'text-rose-300'}>
      <span aria-hidden="true">{up ? '▲' : '▼'} </span>
      {up ? 'Up' : 'Down'} {Math.abs(by)} on the {RECENT_GDS} GDs before
    </span>
  )
}

/** For "your last …": 1 → "GD", 3 → "3 GDs". */
const plural = (count: number, noun: string) => (count === 1 ? noun : `${count} ${noun}s`)
