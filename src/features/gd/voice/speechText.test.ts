import { describe, expect, it } from 'vitest'
import { joinResults, joinText, tidySpeech } from './speechText'

describe('joinResults', () => {
  it('keeps settled words and the guess for the words still coming apart', () => {
    expect(
      joinResults([
        { transcript: 'phones help ', isFinal: true },
        { transcript: ' students take notes', isFinal: true },
        { transcript: 'but they', isFinal: false },
      ]),
    ).toEqual({ final: 'phones help students take notes', interim: 'but they' })
  })

  it("doesn't repeat words when a result repeats everything before it (Chrome on Android)", () => {
    expect(
      joinResults([
        { transcript: 'phones help', isFinal: true },
        { transcript: 'phones help students', isFinal: true },
      ]).final,
    ).toBe('phones help students')
  })

  it('ignores empty results', () => {
    expect(joinResults([{ transcript: '  ', isFinal: true }])).toEqual({ final: '', interim: '' })
  })
})

describe('joinText', () => {
  it('joins with single spaces and skips empty parts', () => {
    expect(joinText('I think', '', ' phones   help ')).toBe('I think phones help')
  })
})

describe('tidySpeech', () => {
  it('starts with a capital, fixes "i" and ends with a full stop', () => {
    expect(tidySpeech('i think   phones help, but i doubt it')).toBe('I think phones help, but I doubt it.')
  })

  it('keeps a question mark, and leaves empty text empty', () => {
    expect(tidySpeech('what about the cost?')).toBe('What about the cost?')
    expect(tidySpeech('   ')).toBe('')
  })
})
