import type { Tip } from '../../scorecard'

/** Three things to do differently in the next GD, each with a line you could say. */
export function Tips({ tips }: { tips: readonly (Tip | string)[] }) {
  return (
    <section aria-labelledby="tips-heading">
      <h2 id="tips-heading" className="text-lg font-semibold text-white">
        For your next GD
      </h2>
      <ol className="mt-4 grid gap-3">
        {tips.map((tip, index) => {
          // Older scorecards store each tip as plain text.
          const { advice, example } = typeof tip === 'string' ? { advice: tip, example: undefined } : tip
          return (
            <li key={advice} className="flex gap-4 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
              <span
                aria-hidden="true"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-violet-500/20 text-sm font-semibold text-violet-200"
              >
                {index + 1}
              </span>
              <div>
                <p className="leading-relaxed text-zinc-200">{advice}</p>
                {example && (
                  <p className="mt-2 leading-relaxed text-violet-200">
                    <span className="text-sm text-zinc-500">Try: </span>“{example}”
                  </p>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </section>
  )
}
