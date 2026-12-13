import { motion, useReducedMotion } from 'motion/react'
import CountUp from '../../components/reactbits/CountUp'
import { categoryBarClass, overallBand } from '../gd/components/scorecard/bands'
import { CATEGORY_LABELS, SCORE_CATEGORIES, type ScoreCategory } from '../gd/scorecard'

// A made-up scorecard for the landing page, laid out like the real one.
const OVERALL = 64
const SCORES: Record<ScoreCategory, number> = { content: 7, clarity: 7, listening: 6, leadership: 5, interruptions: 7 }

/** What you get after every GD, shown before you sign up. Clearly marked as a sample. */
export function SampleScorecard() {
  const reduceMotion = useReducedMotion()
  const band = overallBand(OVERALL)

  return (
    <div className="rounded-3xl border border-white/10 bg-zinc-950/80 p-6 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className={`text-sm font-semibold uppercase tracking-wide ${band.textClass}`}>{band.label}</p>
          <p className="mt-1 text-5xl font-bold text-white">
            <CountUp to={OVERALL} duration={1.6} trigger="view" />
            <span className="ml-1 text-lg font-normal text-zinc-400">/ 100</span>
          </p>
        </div>
        <span className="rounded-full border border-white/15 px-3 py-1 text-xs text-zinc-400">Sample scorecard</span>
      </div>

      <dl className="mt-6 grid gap-3">
        {SCORE_CATEGORIES.map((category, index) => (
          <div key={category}>
            <div className="flex justify-between text-sm">
              <dt className="text-zinc-300">{CATEGORY_LABELS[category]}</dt>
              <dd className="font-semibold text-white">{SCORES[category]}/10</dd>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-white/10">
              {reduceMotion ? (
                <div className={`h-full rounded-full ${categoryBarClass(SCORES[category])}`} style={{ width: `${SCORES[category] * 10}%` }} />
              ) : (
                <motion.div
                  className={`h-full rounded-full ${categoryBarClass(SCORES[category])}`}
                  initial={{ width: 0 }}
                  whileInView={{ width: `${SCORES[category] * 10}%` }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.8, delay: 0.1 * index }}
                />
              )}
            </div>
          </div>
        ))}
      </dl>

      <div className="mt-6 rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-amber-300">What you could have said</p>
        <p className="mt-1 text-sm text-zinc-400">When Vikram said labs are broken:</p>
        <p className="mt-1 text-sm leading-relaxed text-white">
          “Fair point, Vikram, but the logic does not need a lab. Flowcharts and puzzles on paper cost nothing.”
        </p>
      </div>

      <p className="mt-4 text-sm text-zinc-300">
        <span className="text-zinc-500">Tip: </span>
        Answer a cut-in by naming the person before you counter.{' '}
        <span className="text-violet-200">Try: “I hear you, Vikram, but…”</span>
      </p>
    </div>
  )
}
