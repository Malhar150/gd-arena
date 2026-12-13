import { describe, expect, it } from 'vitest'
import type { GdHistoryItem } from '../gd/gdApi'
import { focusArea, summarise } from './stats'

let nextId = 0

/** A GD in the history. Scores are per category, in scorecard order: content, clarity, listening, leadership, interruptions. */
function gd(overall: number | null, categories: [number, number, number, number, number] | null = null, status: 'ended' | 'live' = 'ended'): GdHistoryItem {
  nextId++
  return {
    id: `gd-${nextId}`,
    topic: `Topic ${nextId}`,
    difficulty: 'medium',
    durationMinutes: 5,
    status,
    endReason: status === 'ended' ? 'time_up' : null,
    startedAt: new Date(Date.UTC(2026, 11, 1, 10, nextId)).toISOString(),
    endedAt: null,
    overallScore: overall,
    categoryScores: categories
      ? { content: categories[0], clarity: categories[1], listening: categories[2], leadership: categories[3], interruptions: categories[4] }
      : null,
  }
}

/** The API returns history newest first; tests list GDs oldest first, as you would play them. */
const newestFirst = (...gds: GdHistoryItem[]) => [...gds].reverse()

describe('summarise', () => {
  it('handles a brand-new user', () => {
    expect(summarise([])).toEqual({
      completed: 0,
      lastPlayedAt: null,
      scored: [],
      recentAverage: null,
      change: null,
      best: null,
      focus: null,
    })
  })

  it('counts every ended GD, but only scored ones go into averages and the chart', () => {
    const latestEnded = gd(80)
    const history = newestFirst(gd(60), gd(null), latestEnded, gd(null, null, 'live'))
    const stats = summarise(history)
    expect(stats.completed).toBe(3)
    expect(stats.lastPlayedAt).toBe(latestEnded.startedAt)
    expect(stats.scored.map(g => g.overallScore)).toEqual([60, 80])
    expect(stats.recentAverage).toBe(70)
  })

  it('averages the last five scored GDs and compares them with the five before', () => {
    const older = [40, 40, 50, 50, 45].map(s => gd(s))
    const recent = [60, 55, 65, 70, 50].map(s => gd(s))
    const stats = summarise(newestFirst(...older, ...recent))
    expect(stats.recentAverage).toBe(60)
    expect(stats.change).toBe(60 - 45)
  })

  it('shows no change until there are ten scored GDs to compare', () => {
    const stats = summarise(newestFirst(...[40, 50, 60, 70, 80, 90].map(s => gd(s))))
    expect(stats.recentAverage).toBe(70)
    expect(stats.change).toBeNull()
  })

  it('picks the earliest GD when two share the best score', () => {
    const first = gd(72)
    const stats = summarise(newestFirst(gd(50), first, gd(72)))
    expect(stats.best?.id).toBe(first.id)
  })

  it('bases the focus area on recent GDs only', () => {
    const old = gd(30, [1, 1, 1, 1, 1])
    const recent = [1, 2, 3, 4, 5].map(() => gd(60, [7, 7, 7, 4, 7]))
    expect(summarise(newestFirst(old, ...recent)).focus).toEqual({ category: 'leadership', average: 4, gdCount: 5 })
  })
})

describe('focusArea', () => {
  it('returns the lowest average category, rounded to one decimal', () => {
    expect(focusArea([gd(60, [6, 5, 7, 8, 6]), gd(70, [7, 7, 4, 8, 7])])).toEqual({ category: 'listening', average: 5.5, gdCount: 2 })
  })

  it('breaks ties by scorecard order', () => {
    expect(focusArea([gd(50, [6, 5, 7, 5, 6])])?.category).toBe('clarity')
  })

  it('ignores GDs without category scores and returns null if none have them', () => {
    expect(focusArea([gd(null), gd(10)])).toBeNull()
    expect(focusArea([gd(null), gd(50, [5, 5, 5, 5, 3])])).toEqual({ category: 'interruptions', average: 3, gdCount: 1 })
  })
})
