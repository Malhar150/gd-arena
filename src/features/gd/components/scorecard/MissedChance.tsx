import { SPEAKER_NAMES } from '../../contract'
import type { MissedChance as MissedChanceData } from '../../scorecard'

/** The panel line where you should have spoken up, and a model answer you could have given. */
export function MissedChance({
  chance,
  onShowInTranscript,
}: {
  chance: MissedChanceData
  onShowInTranscript: (messageId: number) => void
}) {
  return (
    <section aria-labelledby="missed-heading">
      <h2 id="missed-heading" className="text-lg font-semibold text-white">
        What you could have said
      </h2>
      <figure className="mt-4 rounded-2xl border border-amber-400/25 bg-amber-500/[0.06] p-5">
        <figcaption className="text-sm text-zinc-400">When {SPEAKER_NAMES[chance.speaker]} said:</figcaption>
        <blockquote className="mt-1 leading-relaxed text-zinc-300">“{chance.line}”</blockquote>
        <p className="mt-5 text-sm font-semibold uppercase tracking-wide text-amber-300">You could have said</p>
        <p className="mt-2 text-lg leading-relaxed text-white">“{chance.answer}”</p>
        <button
          type="button"
          onClick={() => onShowInTranscript(chance.messageId)}
          className="mt-4 text-sm text-zinc-400 underline-offset-4 hover:text-white hover:underline"
        >
          Show in transcript ↓
        </button>
      </figure>
    </section>
  )
}
