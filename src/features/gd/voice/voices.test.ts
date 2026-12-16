import { describe, expect, it } from 'vitest'
import { PANEL } from '../characters'
import { assignVoices, estimateSpeechMs, guessGender, splitForSpeech, type VoiceInfo } from './voices'

const voice = (name: string, lang: string, localService = true): VoiceInfo => ({ name, lang, voiceURI: name, localService })

// Roughly what Edge on Windows offers.
const EDGE = [
  voice('Microsoft Heera - English (India)', 'en-IN'),
  voice('Microsoft Ravi - English (India)', 'en-IN'),
  voice('Microsoft Neerja Online (Natural) - English (India)', 'en-IN', false),
  voice('Microsoft Prabhat Online (Natural) - English (India)', 'en-IN', false),
  voice('Microsoft Ryan Online (Natural) - English (United Kingdom)', 'en-GB', false),
  voice('Microsoft Swara Online (Natural) - Hindi (India)', 'hi-IN', false),
]

// Roughly what Chrome on a laptop offers.
const CHROME = [
  voice('Google US English', 'en-US', false),
  voice('Google UK English Female', 'en-GB', false),
  voice('Google UK English Male', 'en-GB', false),
  voice('Google हिन्दी', 'hi-IN', false),
]

const names = (assigned: Partial<Record<string, VoiceInfo>>) =>
  Object.fromEntries(Object.entries(assigned).map(([id, v]) => [id, v?.name]))

describe('guessGender', () => {
  it('reads common voice names', () => {
    expect(guessGender({ name: 'Microsoft Neerja Online (Natural) - English (India)' })).toBe('female')
    expect(guessGender({ name: 'Microsoft Ravi - English (India)' })).toBe('male')
    expect(guessGender({ name: 'Google UK English Female' })).toBe('female')
    expect(guessGender({ name: 'Google UK English Male' })).toBe('male')
    expect(guessGender({ name: 'Google US English' })).toBe('female')
    expect(guessGender({ name: 'Rishi' })).toBe('male')
    expect(guessGender({ name: 'English India' })).toBeNull()
  })
})

describe('assignVoices', () => {
  it('on Edge, gives everyone a different Indian English voice of the right gender where it can', () => {
    const assigned = names(assignVoices(EDGE, PANEL))
    expect(assigned).toEqual({
      ananya: 'Microsoft Neerja Online (Natural) - English (India)',
      vikram: 'Microsoft Prabhat Online (Natural) - English (India)',
      arjun: 'Microsoft Ravi - English (India)',
      meera: 'Microsoft Heera - English (India)',
      kabir: 'Microsoft Ryan Online (Natural) - English (United Kingdom)',
    })
  })

  it('on Chrome, keeps genders right even when that means sharing a voice', () => {
    const assigned = names(assignVoices(CHROME, PANEL))
    expect(assigned.ananya).toBe('Google UK English Female')
    expect(assigned.meera).toBe('Google US English')
    expect(assigned.vikram).toBe('Google UK English Male')
    expect(assigned.arjun).toBe('Google UK English Male')
    expect(assigned.kabir).toBe('Google UK English Male')
  })

  it('uses the only voice there is for everyone, and never a non-English one', () => {
    const only = voice('English India', 'en_IN')
    expect(Object.values(assignVoices([only, voice('Google हिन्दी', 'hi-IN')], PANEL))).toEqual([only, only, only, only, only])
    expect(assignVoices([voice('Google हिन्दी', 'hi-IN')], PANEL)).toEqual({})
    expect(assignVoices([], PANEL)).toEqual({})
  })
})

describe('splitForSpeech', () => {
  it('keeps a short line whole and tidies its spaces', () => {
    expect(splitForSpeech('  I disagree,   B.  ')).toEqual(['I disagree, B.'])
    expect(splitForSpeech('   ')).toEqual([])
  })

  it('groups sentences into pieces no longer than the limit', () => {
    const text = 'First point is short. Second point is a little longer than that. Third one. Fourth and final point here.'
    const pieces = splitForSpeech(text, 60)
    expect(pieces.length).toBeGreaterThan(1)
    for (const piece of pieces) expect(piece.length).toBeLessThanOrEqual(60)
    expect(pieces.join(' ')).toBe(text)
  })

  it('breaks a very long sentence after commas or spaces, losing nothing', () => {
    const text = Array.from({ length: 30 }, (_, i) => `clause number ${i}`).join(', ') + '.'
    const pieces = splitForSpeech(text, 100)
    for (const piece of pieces) expect(piece.length).toBeLessThanOrEqual(100)
    expect(pieces.join(' ')).toBe(text)
  })
})

describe('estimateSpeechMs', () => {
  it('allows about 14 characters a second, longer when slower', () => {
    expect(estimateSpeechMs('x'.repeat(140), 1)).toBe(10_000)
    expect(estimateSpeechMs('x'.repeat(140), 0.5)).toBe(20_000)
  })
})
