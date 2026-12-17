// The measurable half of the scorecard, computed from the transcript in plain code.
// The LLM judge is given these numbers but never computes them, so they are always exact.

import type { GdMetrics } from '../_shared/scorecard.ts'

/** One saved message, as the judge reads it from gd_messages. */
export interface TranscriptMessage {
  id: number
  speaker: string
  content: string
  flags: { interruptsUser?: boolean; invitesUser?: boolean; isConclusion?: boolean; spoken?: boolean }
  createdAt: string
}

const WORD = /[\p{L}\p{N}]+(?:['’-][\p{L}\p{N}]+)*/gu

export function countWords(text: string): number {
  return text.match(WORD)?.length ?? 0
}

/**
 * Fillers that GD panels notice. Kept to words that are almost always filler in a discussion;
 * "like" and "kind of" are left out because they are too often used correctly.
 */
const FILLERS = ['um', 'umm', 'uh', 'uhh', 'erm', 'hmm', 'basically', 'actually', 'literally', 'you know', 'i mean', 'so yeah']

const FILLER_PATTERNS = FILLERS.map(filler => ({
  filler,
  // Whole words only: "um" must not match inside "umbrella", "actually" not inside "factually".
  pattern: new RegExp(`(?<![\\p{L}\\p{N}])${filler.replace(' ', '\\s+')}(?![\\p{L}\\p{N}])`, 'giu'),
}))

export function countFillers(texts: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = {}
  for (const { filler, pattern } of FILLER_PATTERNS) {
    const found = texts.reduce((sum, text) => sum + (text.match(pattern)?.length ?? 0), 0)
    if (found > 0) counts[filler] = found
  }
  return counts
}

const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places

export function computeMetrics(messages: readonly TranscriptMessage[]): GdMetrics {
  const user = messages.filter(m => m.speaker === 'user')
  const panel = messages.filter(m => m.speaker !== 'user')

  const userWords = user.reduce((sum, m) => sum + countWords(m.content), 0)
  const totalWords = messages.reduce((sum, m) => sum + countWords(m.content), 0)
  const fillers = countFillers(user.map(m => m.content))

  // "Spoke first" means making the first point after the moderator opened the floor.
  const firstPoint = messages.find(m => m.speaker !== 'ananya')
  const opening = messages[0]
  const firstUser = user[0]

  return {
    version: 1,
    userWords,
    totalWords,
    shareOfWords: totalWords > 0 ? round(userWords / totalWords, 3) : 0,
    userTurns: user.length,
    shareOfTurns: messages.length > 0 ? round(user.length / messages.length, 3) : 0,
    averageWordsPerTurn: user.length > 0 ? round(userWords / user.length, 1) : 0,
    timesInterrupted: panel.filter(m => m.flags.interruptsUser).length,
    timesInvited: panel.filter(m => m.flags.invitesUser).length,
    spokeFirst: firstPoint?.speaker === 'user',
    summarised: user.some(m => m.flags.isConclusion),
    fillerCount: Object.values(fillers).reduce((sum, n) => sum + n, 0),
    fillers,
    firstSpokeAfterSeconds:
      firstUser && opening
        ? Math.max(0, Math.round((Date.parse(firstUser.createdAt) - Date.parse(opening.createdAt)) / 1000))
        : null,
  }
}
