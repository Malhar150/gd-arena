import { describe, expect, it } from 'vitest'
import { describeAllowance, formatUnlockTime, formatWait, gdsLeft, isDailyLimitError } from './allowance'

// Local-time dates, so the tests pass in any time zone.
const now = new Date(2026, 11, 14, 13, 0)
const at = (hours: number, minutes = 0) => new Date(2026, 11, 14, hours, minutes)
const timeOfDay = (date: Date) => `${date.getHours()}:${String(date.getMinutes()).padStart(2, '0')}`

describe('gdsLeft', () => {
  it('never goes below zero, even if the limit was lowered after GDs were started', () => {
    expect(gdsLeft({ limit: 3, used: 1, nextUnlockAt: null })).toBe(2)
    expect(gdsLeft({ limit: 2, used: 5, nextUnlockAt: null })).toBe(0)
  })
})

describe('formatWait', () => {
  it('shows hours and minutes', () => {
    expect(formatWait(190 * 60_000)).toBe('3 h 10 min')
    expect(formatWait(120 * 60_000)).toBe('2 h')
    expect(formatWait(45 * 60_000)).toBe('45 min')
  })

  it('rounds up, so it never promises "0 min"', () => {
    expect(formatWait(1_000)).toBe('1 min')
    expect(formatWait(59 * 60_000 + 1)).toBe('1 h')
  })
})

describe('formatUnlockTime', () => {
  it('shows only the time for later today', () => {
    expect(formatUnlockTime(at(16, 12), now, timeOfDay)).toBe('at 16:12')
  })

  it('says tomorrow when the unlock is after midnight', () => {
    expect(formatUnlockTime(new Date(2026, 11, 15, 9, 5), now, timeOfDay)).toBe('tomorrow at 9:05')
  })
})

describe('describeAllowance', () => {
  it('counts down while GDs are left', () => {
    const text = describeAllowance({ limit: 3, used: 1, nextUnlockAt: null }, now, timeOfDay)
    expect(text.canStart).toBe(true)
    expect(text.headline).toBe('2 of 3 GDs left')
  })

  it('uses the singular for a limit of one', () => {
    expect(describeAllowance({ limit: 1, used: 0, nextUnlockAt: null }, now, timeOfDay).headline).toBe('1 of 1 GD left')
    expect(describeAllowance({ limit: 1, used: 1, nextUnlockAt: at(16, 0) }, now, timeOfDay).headline).toBe(
      "You've used your GD for now",
    )
  })

  it('blocks starting and says when the next GD unlocks today', () => {
    const text = describeAllowance({ limit: 3, used: 3, nextUnlockAt: at(16, 12) }, now, timeOfDay)
    expect(text.canStart).toBe(false)
    expect(text.headline).toBe("You've used all 3 GDs for now")
    expect(text.detail).toBe('Your next GD unlocks at 16:12 (in 3 h 12 min).')
  })

  it('says tomorrow when the next GD unlocks after midnight', () => {
    const text = describeAllowance({ limit: 3, used: 3, nextUnlockAt: new Date(2026, 11, 15, 9, 5) }, now, timeOfDay)
    expect(text.detail).toBe('Your next GD unlocks tomorrow at 9:05 (in 20 h 5 min).')
  })

  it('does not show a negative wait if the unlock time has just passed', () => {
    const text = describeAllowance({ limit: 3, used: 3, nextUnlockAt: at(12, 59) }, now, timeOfDay)
    expect(text.canStart).toBe(false)
    expect(text.detail).toBe('Your next GD unlocks in a moment.')
  })

  it('explains an account with new GDs turned off', () => {
    const text = describeAllowance({ limit: 0, used: 0, nextUnlockAt: null }, now, timeOfDay)
    expect(text.canStart).toBe(false)
    expect(text.headline).toBe('New GDs are turned off for this account')
  })
})

describe('isDailyLimitError', () => {
  it('recognises the database refusal by its hint', () => {
    expect(isDailyLimitError({ code: 'P0001', message: 'You have used all 3 GDs', hint: 'daily_gd_limit' })).toBe(true)
  })

  it('ignores other errors', () => {
    expect(isDailyLimitError({ code: '42501', hint: null })).toBe(false)
    expect(isDailyLimitError(new Error('network'))).toBe(false)
    expect(isDailyLimitError(null)).toBe(false)
  })
})
