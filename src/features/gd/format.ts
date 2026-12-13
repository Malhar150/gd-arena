/** 125 → "2:05" */
export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export const DIFFICULTY_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const

/** The DOM id of a transcript row, so the scorecard can scroll to a quoted message. */
export const messageElementId = (messageId: string | number) => `message-${messageId}`

const shortDate = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

/** "12 Dec" */
export const formatShortDate = (iso: string) => shortDate.format(new Date(iso))

/** "12 Dec 2026, 6:32 pm" */
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

const time = new Intl.DateTimeFormat('en-IN', { timeStyle: 'short' })

/** "6:32 pm" */
export const formatTime = (iso: string) => time.format(new Date(iso))
