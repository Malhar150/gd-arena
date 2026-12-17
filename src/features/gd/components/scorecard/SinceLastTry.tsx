import { Link } from 'react-router'
import { DIFFICULTY_LABELS, formatShortDate } from '../../format'
import type { GdHistoryItem } from '../../gdApi'
import { formatChange, type CategoryChange, type TryComparison } from '../../retry'
import { CATEGORY_LABELS, type ScoreCategory } from '../../scorecard'
import type { Difficulty } from '../../contract'

/** The sign carries the meaning; the colour only repeats it. */
function changeClass(change: number): string {
  if (change > 0) return 'text-emerald-300'
  if (change < 0) return 'text-rose-300'
  return 'text-zinc-400'
}

const label = (category: ScoreCategory) => CATEGORY_LABELS[category]

function summary({ biggestGain, biggestDrop }: TryComparison): string {
  const gain = (c: CategoryChange) => `${label(c.category)} improved most (${formatChange(c.change)})`
  const drop = (c: CategoryChange) => `${label(c.category)} slipped (${formatChange(c.change)})`
  if (biggestGain && biggestDrop) return `${gain(biggestGain)}. ${drop(biggestDrop)}.`
  if (biggestGain) return `${gain(biggestGain)}, and nothing went down.`
  if (biggestDrop) return `Nothing improved this time. ${drop(biggestDrop)}.`
  return 'Every category scored the same as last time.'
}

/**
 * How this GD compares with your last try at the same topic: the overall score and each category,
 * before → after. Shown only when there is an earlier scored try.
 */
export function SinceLastTry({
  comparison,
  previous,
  difficulty,
}: {
  comparison: TryComparison
  previous: GdHistoryItem
  /** This GD's difficulty: a change of difficulty is pointed out, since it moves scores too. */
  difficulty: Difficulty
}) {
  const otherDifficulty = previous.difficulty !== difficulty
  return (
    <section aria-labelledby="since-heading">
      <h2 id="since-heading" className="text-lg font-semibold text-white">
        Since your last try
      </h2>
      <p className="mt-1 text-sm text-zinc-400">
        Same topic on {formatShortDate(previous.startedAt)}, {DIFFICULTY_LABELS[previous.difficulty]}
        {otherDifficulty && ` (this time ${DIFFICULTY_LABELS[difficulty]}, so the scores aren't a like-for-like comparison)`}.{' '}
        <Link to={`/app/gd/${previous.id}/results`} className="text-violet-300 underline-offset-2 hover:text-violet-200 hover:underline">
          Open that scorecard
        </Link>
      </p>

      <div className="mt-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4 sm:p-5">
        <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <span className="text-zinc-300">Overall</span>
          <span className="text-lg tabular-nums text-zinc-400">
            {comparison.overallBefore} → <span className="text-2xl font-semibold text-white">{comparison.overallAfter}</span>
          </span>
          <span className={`text-lg font-semibold tabular-nums ${changeClass(comparison.overallChange)}`}>
            {formatChange(comparison.overallChange)}
          </span>
        </p>
        <p className="mt-2 text-sm text-zinc-300">{summary(comparison)}</p>

        <ul className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
          {comparison.categories.map(c => (
            <li key={c.category} className="rounded-xl bg-white/[0.04] px-3 py-2">
              <p className="text-xs text-zinc-400">{label(c.category)}</p>
              <p className="mt-0.5 tabular-nums text-zinc-200">
                {c.before} → {c.after}{' '}
                <span className={`font-semibold ${changeClass(c.change)}`}>{formatChange(c.change)}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
