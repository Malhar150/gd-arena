import { motion, useReducedMotion } from 'motion/react'
import { CATEGORY_LABELS, SCORE_CATEGORIES, type ScoredJudgement } from '../../scorecard'
import { categoryBarClass } from './bands'

/** The five category scores out of 10, each with the judge's one-line reason. */
export function ScoreBreakdown({ scores }: { scores: ScoredJudgement['scores'] }) {
  const reduceMotion = useReducedMotion()

  return (
    <section aria-labelledby="breakdown-heading">
      <h2 id="breakdown-heading" className="text-lg font-semibold text-white">
        Breakdown
      </h2>
      <ul className="mt-4 grid gap-3">
        {SCORE_CATEGORIES.map((category, index) => {
          const { score, reason } = scores[category]
          return (
            <li key={category} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <div className="flex items-baseline justify-between gap-4">
                <span className="font-medium text-zinc-100">{CATEGORY_LABELS[category]}</span>
                <span className="text-sm tabular-nums text-zinc-300">
                  <span className="text-lg font-semibold text-white">{score}</span>/10
                </span>
              </div>
              <div
                className="mt-2 h-2 overflow-hidden rounded-full bg-white/10"
                role="meter"
                aria-label={CATEGORY_LABELS[category]}
                aria-valuemin={1}
                aria-valuemax={10}
                aria-valuenow={score}
              >
                <motion.div
                  className={`h-full rounded-full ${categoryBarClass(score)}`}
                  initial={{ width: reduceMotion ? `${score * 10}%` : '0%' }}
                  animate={{ width: `${score * 10}%` }}
                  transition={{ duration: reduceMotion ? 0 : 0.8, delay: reduceMotion ? 0 : 0.3 + index * 0.08, ease: 'easeOut' }}
                />
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">{reason}</p>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
