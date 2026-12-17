// Trying a topic again: the link from a scorecard back to the setup page, and the comparison with
// your last try on the same topic. Plain functions, so they can be tested without a browser.

import { DIFFICULTIES, DURATIONS_MINUTES, LIMITS, type Difficulty, type DurationMinutes } from './contract'
import { SCORE_CATEGORIES, type ScoreCategory } from './scorecard'

/** What a "Try this topic again" link carries. Every part is optional: a bad or missing value is left out. */
export interface RetryChoice {
  topic?: string
  difficulty?: Difficulty
  durationMinutes?: DurationMinutes
}

/** Topics shorter than this can't start a GD (the setup page has the same rule). */
export const MIN_TOPIC_LENGTH = 3

/** The setup page, filled in with this GD's topic, difficulty and length. */
export function retryLink(gd: { topic: string; difficulty: Difficulty; durationMinutes: DurationMinutes }): string {
  const params = new URLSearchParams({ topic: gd.topic, difficulty: gd.difficulty, minutes: String(gd.durationMinutes) })
  return `/app/gd/new?${params}`
}

/** Reads a retry link's query string. Anything that isn't a valid choice is ignored, so a hand-edited link can't break the page. */
export function readRetryChoice(search: string | URLSearchParams): RetryChoice {
  const params = typeof search === 'string' ? new URLSearchParams(search) : search
  const choice: RetryChoice = {}

  const topic = params.get('topic')?.trim().replace(/\s+/g, ' ')
  if (topic && topic.length >= MIN_TOPIC_LENGTH) choice.topic = topic.slice(0, LIMITS.topicLength)

  const difficulty = params.get('difficulty')
  if (DIFFICULTIES.includes(difficulty as Difficulty)) choice.difficulty = difficulty as Difficulty

  const minutes = Number(params.get('minutes'))
  if (DURATIONS_MINUTES.includes(minutes as DurationMinutes)) choice.durationMinutes = minutes as DurationMinutes

  return choice
}

/** One GD's scores, as the comparison needs them. */
export interface TryScores {
  overall: number
  categories: Record<ScoreCategory, number>
}

export interface CategoryChange {
  category: ScoreCategory
  before: number
  after: number
  /** after - before */
  change: number
}

export interface TryComparison {
  overallBefore: number
  overallAfter: number
  overallChange: number
  /** In scorecard order. */
  categories: CategoryChange[]
  /** The category that went up most, if any went up. Ties go to the first in scorecard order. */
  biggestGain: CategoryChange | null
  /** The category that went down most, if any went down. */
  biggestDrop: CategoryChange | null
}

/** How this try compares with the one before it. */
export function compareTries(before: TryScores, after: TryScores): TryComparison {
  const categories = SCORE_CATEGORIES.map(category => {
    const b = before.categories[category]
    const a = after.categories[category]
    return { category, before: b, after: a, change: a - b }
  })
  const pick = (better: (x: CategoryChange, y: CategoryChange) => boolean, keep: (c: CategoryChange) => boolean) =>
    categories.filter(keep).reduce<CategoryChange | null>((best, c) => (best === null || better(c, best) ? c : best), null)

  return {
    overallBefore: before.overall,
    overallAfter: after.overall,
    overallChange: after.overall - before.overall,
    categories,
    biggestGain: pick((x, y) => x.change > y.change, c => c.change > 0),
    biggestDrop: pick((x, y) => x.change < y.change, c => c.change < 0),
  }
}

/** "+3", "−2" (a real minus sign) or "±0". */
export function formatChange(change: number): string {
  if (change > 0) return `+${change}`
  if (change < 0) return `−${Math.abs(change)}`
  return '±0'
}
