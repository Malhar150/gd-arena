import { describeAllowance, gdsLeft, type GdAllowance } from '../allowance'
import { formatTime } from '../format'
import type { AllowanceState } from '../useGdAllowance'

/** Above this many, one dot per GD is more noise than help, so only the text is shown. */
const MAX_DOTS = 10

const timeOfDay = (date: Date) => formatTime(date.toISOString())

/**
 * "2 of 3 GDs left", or when the next GD unlocks. If the count can't be loaded it says so quietly
 * and leaves the Start button alone: the database still enforces the limit.
 * `compact` drops the explanation line, for tight spots like the setup page's bottom bar.
 */
export function GdAllowanceNote({
  state,
  now,
  onRetry,
  compact = false,
  className = '',
}: {
  state: AllowanceState
  now: Date
  onRetry: () => void
  compact?: boolean
  className?: string
}) {
  if (state.status === 'loading') {
    return <p className={`text-sm text-zinc-500 ${className}`}>Checking how many GDs you have left…</p>
  }

  if (state.status === 'error') {
    return (
      <p className={`text-sm text-zinc-500 ${className}`}>
        Couldn't check how many GDs you have left.{' '}
        <button type="button" onClick={onRetry} className="text-zinc-300 underline hover:text-white">
          Try again
        </button>
      </p>
    )
  }

  const text = describeAllowance(state.allowance, now, timeOfDay)
  return (
    <div className={`text-sm ${className}`}>
      {/* Only the headline is a live region: the countdown below changes every minute and shouldn't be announced. */}
      <p role="status" className={`flex items-center gap-2 font-medium ${text.canStart ? 'text-zinc-200' : 'text-amber-200'}`}>
        <AllowanceDots allowance={state.allowance} />
        {text.headline}
      </p>
      {!compact && <p className="mt-1 text-zinc-400">{text.detail}</p>}
    </div>
  )
}

/** One dot per GD: filled for each one left, hollow for each one used. */
function AllowanceDots({ allowance }: { allowance: GdAllowance }) {
  if (allowance.limit === 0 || allowance.limit > MAX_DOTS) return null
  const left = gdsLeft(allowance)
  return (
    <span aria-hidden="true" className="flex gap-1">
      {Array.from({ length: allowance.limit }, (_, i) => (
        <span
          key={i}
          className={`h-2.5 w-2.5 rounded-full ${i < left ? 'bg-violet-400' : 'border border-zinc-500 bg-transparent'}`}
        />
      ))}
    </span>
  )
}
