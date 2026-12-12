import { formatClock } from '../../format'
import { FAIR_SHARE_OF_TURNS, type GdMetrics } from '../../scorecard'

interface Stat {
  label: string
  value: string
  note?: string
  /** Highlights numbers a GD panel would frown on. */
  warn?: boolean
}

/**
 * Airtime is compared by turns, not words: the AI panel speaks in short lines, so your share
 * of words is always higher and would make almost everyone look dominant.
 */
function turnsNote(metrics: GdMetrics): { note: string; warn: boolean } {
  const fair = `fair share ≈ ${Math.round(FAIR_SHARE_OF_TURNS * 100)}%`
  const words = `${Math.round(metrics.shareOfWords * 100)}% of all words`
  if (metrics.shareOfTurns < 0.1) return { note: `below the ${fair} · ${words}`, warn: true }
  if (metrics.shareOfTurns > 0.4) return { note: `well above the ${fair} · ${words}`, warn: true }
  return { note: `${fair} · ${words}`, warn: false }
}

function fillerNote(fillers: Record<string, number>): string | undefined {
  const top = Object.entries(fillers)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([word, count]) => `“${word}” ×${count}`)
  return top.length > 0 ? top.join(', ') : undefined
}

/** Measured in code from the transcript, so these numbers are exact, unlike the judge's opinion. */
export function YourNumbers({ metrics }: { metrics: GdMetrics }) {
  const share = turnsNote(metrics)
  const stats: Stat[] = [
    { label: 'Share of turns', value: `${Math.round(metrics.shareOfTurns * 100)}%`, note: share.note, warn: share.warn },
    { label: 'Your messages', value: String(metrics.userTurns), warn: metrics.userTurns === 0 },
    { label: 'Words per message', value: String(metrics.averageWordsPerTurn), note: 'on average' },
    {
      label: 'First spoke after',
      value: metrics.firstSpokeAfterSeconds === null ? 'Never' : formatClock(metrics.firstSpokeAfterSeconds),
      note: metrics.spokeFirst ? 'you opened the discussion' : undefined,
      warn: metrics.firstSpokeAfterSeconds === null || metrics.firstSpokeAfterSeconds > 120,
    },
    { label: 'Times cut in on', value: String(metrics.timesInterrupted) },
    { label: 'Times invited to speak', value: String(metrics.timesInvited), warn: metrics.timesInvited > 1 },
    { label: 'Gave a conclusion', value: metrics.summarised ? 'Yes' : 'No', warn: !metrics.summarised },
    { label: 'Filler words', value: String(metrics.fillerCount), note: fillerNote(metrics.fillers), warn: metrics.fillerCount >= 5 },
  ]

  return (
    <section aria-labelledby="numbers-heading">
      <h2 id="numbers-heading" className="text-lg font-semibold text-white">
        Your numbers
      </h2>
      <dl className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(stat => (
          <div key={stat.label} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
            <dt className="text-xs uppercase tracking-wide text-zinc-500">{stat.label}</dt>
            <dd className={`mt-1 text-2xl font-semibold tabular-nums ${stat.warn ? 'text-amber-300' : 'text-white'}`}>
              {stat.value}
            </dd>
            {stat.note && <dd className="mt-1 text-xs text-zinc-400">{stat.note}</dd>}
          </div>
        ))}
      </dl>
    </section>
  )
}
