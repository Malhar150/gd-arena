/** 125 → "2:05" */
export function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export const DIFFICULTY_LABELS = { easy: 'Easy', medium: 'Medium', hard: 'Hard' } as const

/** The DOM id of a transcript row, so the scorecard can scroll to a quoted message. */
export const messageElementId = (messageId: string | number) => `message-${messageId}`
