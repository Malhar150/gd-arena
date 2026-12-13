// The numbers on the dashboard, worked out from the GD history in plain functions so they are easy to test.

import type { GdHistoryItem } from '../gd/gdApi'
import { SCORE_CATEGORIES, type ScoreCategory } from '../gd/scorecard'

/** "Recent" means your last five scored GDs, compared with the five before them. */
export const RECENT_GDS = 5

/** The trend chart shows at most this many GDs, so it stays readable. */
export const CHART_GDS = 20

/** A GD that has an overall score. */
export type ScoredGd = GdHistoryItem & { overallScore: number }

export interface FocusArea {
  category: ScoreCategory
  /** Average score for this category, 1 to 10, rounded to one decimal. */
  average: number
  /** How many GDs the average is based on. */
  gdCount: number
}

export interface DashboardStats {
  /** GDs that have ended, scored or not. */
  completed: number
  /** When the most recent finished GD started, or null if none has finished. */
  lastPlayedAt: string | null
  /** Scored GDs, oldest first. */
  scored: ScoredGd[]
  /** Average overall score of the last RECENT_GDS scored GDs (whole number), or null if there are none. */
  recentAverage: number | null
  /** Change against the RECENT_GDS before them; null until there are enough GDs to compare. */
  change: number | null
  best: ScoredGd | null
  /** Your weakest category lately: the one to work on next. */
  focus: FocusArea | null
}

const mean = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0) / values.length

const isScored = (gd: GdHistoryItem): gd is ScoredGd => gd.status === 'ended' && gd.overallScore !== null

/** History comes newest first; stats read more naturally oldest first. */
export function summarise(history: readonly GdHistoryItem[]): DashboardStats {
  const scored = history.filter(isScored).reverse()
  const recent = scored.slice(-RECENT_GDS)
  const previous = scored.slice(-2 * RECENT_GDS, -RECENT_GDS)

  const recentAverage = recent.length > 0 ? Math.round(mean(recent.map(gd => gd.overallScore))) : null
  const change =
    recentAverage !== null && previous.length === RECENT_GDS
      ? recentAverage - Math.round(mean(previous.map(gd => gd.overallScore)))
      : null

  // The first GD with the top score wins a tie, so "best" doesn't jump around between equal scores.
  const best = scored.reduce<ScoredGd | null>((top, gd) => (top === null || gd.overallScore > top.overallScore ? gd : top), null)

  const ended = history.filter(gd => gd.status === 'ended')
  return {
    completed: ended.length,
    lastPlayedAt: ended[0]?.startedAt ?? null,
    scored,
    recentAverage,
    change,
    best,
    focus: focusArea(recent),
  }
}

/** The lowest average category across these GDs. Ties go to the earlier category in the scorecard order. */
export function focusArea(gds: readonly GdHistoryItem[]): FocusArea | null {
  const withScores = gds.flatMap(gd => (gd.categoryScores ? [gd.categoryScores] : []))
  if (withScores.length === 0) return null

  let focus: FocusArea | null = null
  for (const category of SCORE_CATEGORIES) {
    const average = Math.round(mean(withScores.map(scores => scores[category])) * 10) / 10
    if (focus === null || average < focus.average) focus = { category, average, gdCount: withScores.length }
  }
  return focus
}
