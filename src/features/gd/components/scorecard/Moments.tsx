import type { Moment } from '../../scorecard'

interface MomentCardProps {
  kind: 'best' | 'weakest'
  moment: Moment
  onShowInTranscript: (messageId: number) => void
}

const STYLES = {
  best: { title: 'Best moment', border: 'border-emerald-400/25', bg: 'bg-emerald-500/[0.06]', accent: 'text-emerald-300' },
  weakest: { title: 'Weakest moment', border: 'border-rose-400/25', bg: 'bg-rose-500/[0.06]', accent: 'text-rose-300' },
}

function MomentCard({ kind, moment, onShowInTranscript }: MomentCardProps) {
  const style = STYLES[kind]
  return (
    <figure className={`flex flex-col rounded-2xl border p-5 ${style.border} ${style.bg}`}>
      <figcaption className={`text-sm font-semibold uppercase tracking-wide ${style.accent}`}>{style.title}</figcaption>
      <blockquote className="mt-3 text-lg leading-relaxed text-white">“{moment.quote}”</blockquote>
      <p className="mt-3 text-sm leading-relaxed text-zinc-300">{moment.why}</p>
      <button
        type="button"
        onClick={() => onShowInTranscript(moment.messageId)}
        className="mt-auto self-start pt-4 text-sm text-zinc-400 underline-offset-4 hover:text-white hover:underline"
      >
        Show in transcript ↓
      </button>
    </figure>
  )
}

/** Your best and weakest messages, quoted word for word. */
export function Moments({
  best,
  weakest,
  onShowInTranscript,
}: {
  best: Moment
  weakest: Moment
  onShowInTranscript: (messageId: number) => void
}) {
  return (
    <section aria-labelledby="moments-heading">
      <h2 id="moments-heading" className="text-lg font-semibold text-white">
        In your own words
      </h2>
      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <MomentCard kind="best" moment={best} onShowInTranscript={onShowInTranscript} />
        <MomentCard kind="weakest" moment={weakest} onShowInTranscript={onShowInTranscript} />
      </div>
    </section>
  )
}
