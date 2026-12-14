// How many GDs the signed-in user can still start. The database enforces the limit (a trigger on
// gd_sessions, see the add_daily_gd_limit migration); this file only words it for the screen.
// If the count can't be loaded, the app still lets you try: the database has the final say.

export interface GdAllowance {
  /** GDs allowed in any 24 hours. 0 means new GDs are turned off for this account. */
  limit: number
  /** GDs started in the last 24 hours. */
  used: number
  /** When the next GD becomes available, if none are left now. */
  nextUnlockAt: Date | null
}

export interface AllowanceText {
  canStart: boolean
  headline: string
  detail: string
}

export const gdsLeft = (allowance: GdAllowance): number => Math.max(0, allowance.limit - allowance.used)

/** 190 minutes → "3 h 10 min", 45 minutes → "45 min". Rounds up, so it never says "0 min". */
export function formatWait(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000))
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  if (hours === 0) return `${minutes} min`
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`
}

const sameDay = (a: Date, b: Date) =>
  a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate()

/**
 * "at 4:12 pm" if it is later today, otherwise "tomorrow at 9:05 am". A GD always unlocks within
 * 24 hours, so those are the only two cases.
 */
export function formatUnlockTime(at: Date, now: Date, timeOfDay: (date: Date) => string): string {
  const time = timeOfDay(at)
  return sameDay(at, now) ? `at ${time}` : `tomorrow at ${time}`
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`

/** What to show next to "Start a GD", and whether starting one is allowed right now. */
export function describeAllowance(allowance: GdAllowance, now: Date, timeOfDay: (date: Date) => string): AllowanceText {
  if (allowance.limit === 0) {
    return {
      canStart: false,
      headline: 'New GDs are turned off for this account',
      detail: 'Your past GDs and scorecards are still here.',
    }
  }

  const left = gdsLeft(allowance)
  if (left > 0) {
    return {
      canStart: true,
      headline: `${left} of ${plural(allowance.limit, 'GD')} left`,
      detail: 'Each GD counts towards your limit for 24 hours after you start it.',
    }
  }

  const headline = allowance.limit === 1 ? "You've used your GD for now" : `You've used all ${allowance.limit} GDs for now`
  if (!allowance.nextUnlockAt) return { canStart: false, headline, detail: 'Please try again later.' }

  const wait = allowance.nextUnlockAt.getTime() - now.getTime()
  if (wait <= 0) return { canStart: false, headline, detail: 'Your next GD unlocks in a moment.' }
  return {
    canStart: false,
    headline,
    detail: `Your next GD unlocks ${formatUnlockTime(allowance.nextUnlockAt, now, timeOfDay)} (in ${formatWait(wait)}).`,
  }
}

/** The database's answer when a new GD would go over the limit (see enforce_daily_gd_limit). */
export function isDailyLimitError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { hint?: unknown }).hint === 'daily_gd_limit'
}
