import { motion, useReducedMotion } from 'motion/react'
import CountUp from '../../../../components/reactbits/CountUp'
import { isBrief, type GdMetrics, type Judgement } from '../../scorecard'
import { overallBand } from './bands'

const RADIUS = 52
const CIRCUMFERENCE = 2 * Math.PI * RADIUS

function ScoreRing({ score }: { score: number }) {
  const reduceMotion = useReducedMotion()
  const band = overallBand(score)
  const filled = CIRCUMFERENCE * (1 - score / 100)

  return (
    <div className="relative h-40 w-40 shrink-0 sm:h-44 sm:w-44">
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={RADIUS} fill="none" strokeWidth="10" className="stroke-white/10" />
        <motion.circle
          cx="60"
          cy="60"
          r={RADIUS}
          fill="none"
          strokeWidth="10"
          strokeLinecap="round"
          className={band.strokeClass}
          strokeDasharray={CIRCUMFERENCE}
          initial={{ strokeDashoffset: reduceMotion ? filled : CIRCUMFERENCE }}
          animate={{ strokeDashoffset: filled }}
          transition={{ duration: reduceMotion ? 0 : 1.6, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span aria-hidden="true" className="text-5xl font-bold tabular-nums text-white">
          <CountUp to={score} duration={reduceMotion ? 0 : 1.6} />
        </span>
        <span aria-hidden="true" className="text-sm text-zinc-400">
          out of 100
        </span>
        <span className="sr-only">Overall score: {score} out of 100</span>
      </div>
    </div>
  )
}

function wordsSaid(words: number): string {
  return words === 0 ? 'nothing' : `${words} ${words === 1 ? 'word' : 'words'}`
}

/** The headline: the animated overall score and the judge's verdict, or why there is no score. */
export function ScoreHero({ judgement, metrics }: { judgement: Judgement; metrics: GdMetrics }) {
  if (judgement.status === 'not_enough_speech') {
    return (
      <section className="rounded-3xl border border-amber-400/20 bg-amber-500/[0.06] p-6 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-amber-300">Not scored</p>
        <h2 className="mt-2 text-2xl font-bold text-white">
          You said {wordsSaid(metrics.userWords)} in this GD
        </h2>
        <p className="mt-3 max-w-2xl text-zinc-300">
          That is too little for an honest score. In a real placement GD, staying this quiet usually means elimination,
          whatever you know about the topic. The tips below will help you get in next time.
        </p>
      </section>
    )
  }

  const band = overallBand(judgement.overall)
  return (
    <section className="flex flex-col items-center gap-6 rounded-3xl border border-white/10 bg-white/[0.03] p-6 sm:flex-row sm:items-center sm:gap-10 sm:p-8">
      <ScoreRing score={judgement.overall} />
      <div className="text-center sm:text-left">
        <p className={`text-sm font-semibold uppercase tracking-wide ${band.textClass}`}>{band.label}</p>
        <p className="mt-2 text-lg leading-relaxed text-zinc-100 sm:text-xl">{judgement.verdict}</p>
        {isBrief(metrics) && (
          <p className="mt-3 text-sm text-amber-200/90">
            You said {wordsSaid(metrics.userWords)} in this GD, so every score is capped low. In a real placement GD, staying
            this quiet usually means elimination.
          </p>
        )}
      </div>
    </section>
  )
}
