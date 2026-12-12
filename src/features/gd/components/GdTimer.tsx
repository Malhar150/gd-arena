import { formatClock } from '../format'

/** The countdown in the room's top bar. Turns amber in the last minute. */
export function GdTimer({ secondsLeft }: { secondsLeft: number }) {
  const urgent = secondsLeft <= 60
  return (
    <span
      role="timer"
      aria-label={`${formatClock(secondsLeft)} left`}
      className={`shrink-0 rounded-lg px-2.5 py-1 font-mono text-base font-semibold sm:px-3 sm:py-1.5 sm:text-lg tabular-nums ring-1 ${
        urgent ? 'bg-amber-500/10 text-amber-300 ring-amber-400/30' : 'bg-white/5 text-white ring-white/10'
      }`}
    >
      {formatClock(secondsLeft)}
    </span>
  )
}
