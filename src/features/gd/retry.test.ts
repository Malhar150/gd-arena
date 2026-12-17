import { describe, expect, it } from 'vitest'
import { compareTries, formatChange, readRetryChoice, retryLink, type TryScores } from './retry'

describe('retryLink and readRetryChoice', () => {
  it('round-trips a topic with punctuation, quotes and an ampersand', () => {
    const topic = 'Is "work from home" here to stay? R&D, 50% remote & more'
    const link = retryLink({ topic, difficulty: 'hard', durationMinutes: 10 })
    expect(link.startsWith('/app/gd/new?')).toBe(true)
    expect(readRetryChoice(link.split('?')[1])).toEqual({ topic, difficulty: 'hard', durationMinutes: 10 })
  })

  it('ignores values that are not real choices', () => {
    expect(readRetryChoice('?topic=AI%20in%20exams&difficulty=extreme&minutes=7')).toEqual({ topic: 'AI in exams' })
    expect(readRetryChoice('minutes=abc&difficulty=')).toEqual({})
  })

  it('drops a topic that is too short and tidies spaces', () => {
    expect(readRetryChoice('topic=%20a%20')).toEqual({})
    expect(readRetryChoice('topic=%20%20Should%20%20AI%20%0A%20grade%20exams%3F%20')).toEqual({ topic: 'Should AI grade exams?' })
  })

  it('cuts an over-long topic to the limit', () => {
    const topic = readRetryChoice(new URLSearchParams({ topic: 'x'.repeat(500) })).topic
    expect(topic).toHaveLength(200)
  })
})

const scores = (overall: number, [content, clarity, listening, leadership, interruptions]: number[]): TryScores => ({
  overall,
  categories: { content, clarity, listening, leadership, interruptions },
})

describe('compareTries', () => {
  it('reports the overall change and every category in scorecard order', () => {
    const result = compareTries(scores(54, [6, 5, 4, 5, 6]), scores(62, [7, 5, 7, 6, 5]))
    expect(result.overallChange).toBe(8)
    expect(result.categories.map(c => [c.category, c.change])).toEqual([
      ['content', 1],
      ['clarity', 0],
      ['listening', 3],
      ['leadership', 1],
      ['interruptions', -1],
    ])
    expect(result.biggestGain?.category).toBe('listening')
    expect(result.biggestDrop?.category).toBe('interruptions')
  })

  it('has no biggest gain when nothing went up, and no biggest drop when nothing went down', () => {
    const same = compareTries(scores(50, [5, 5, 5, 5, 5]), scores(50, [5, 5, 5, 5, 5]))
    expect(same.biggestGain).toBeNull()
    expect(same.biggestDrop).toBeNull()

    const worse = compareTries(scores(60, [6, 6, 6, 6, 6]), scores(40, [4, 5, 6, 3, 6]))
    expect(worse.biggestGain).toBeNull()
    expect(worse.biggestDrop?.category).toBe('leadership')
    expect(worse.overallChange).toBe(-20)
  })

  it('breaks ties by scorecard order', () => {
    const result = compareTries(scores(50, [5, 5, 5, 5, 5]), scores(60, [5, 7, 7, 5, 5]))
    expect(result.biggestGain?.category).toBe('clarity')
  })
})

describe('formatChange', () => {
  it('signs every change', () => {
    expect(formatChange(3)).toBe('+3')
    expect(formatChange(-2)).toBe('−2')
    expect(formatChange(0)).toBe('±0')
  })
})
