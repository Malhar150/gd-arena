// Pure helpers for reading the panel's lines aloud: which browser voice each panellist gets,
// how a line is cut into pieces, and roughly how long it takes to say. No browser APIs in here,
// so all of it can be tested directly.

import type { Character } from '../characters'
import type { AiSpeaker } from '../contract'

/** The parts of a browser voice (SpeechSynthesisVoice) this app uses. */
export interface VoiceInfo {
  name: string
  lang: string
  voiceURI: string
  localService: boolean
}

// Browsers don't say whether a voice sounds male or female, so guess from well-known voice names
// (Edge, Chrome, Windows, macOS and iOS). An unknown name is still usable, just less preferred.
const FEMALE = new Set([
  'female', 'woman', 'heera', 'neerja', 'veena', 'isha', 'kalpana', 'aditi', 'raveena', 'priya', 'swara', 'zira',
  'samantha', 'karen', 'moira', 'tessa', 'susan', 'hazel', 'aria', 'jenny', 'sonia', 'libby', 'emma', 'ava',
  'allison', 'serena', 'fiona', 'kate', 'victoria', 'salli', 'joanna', 'kendra', 'kimberly', 'ivy', 'natasha',
  'catherine', 'clara', 'michelle', 'sara', 'emily', 'nicky', 'martha', 'maisie', 'linda', 'heather',
])
const MALE = new Set([
  'male', 'man', 'ravi', 'prabhat', 'rishi', 'hemant', 'madhur', 'david', 'mark', 'daniel', 'alex', 'fred', 'guy',
  'ryan', 'george', 'thomas', 'arthur', 'oliver', 'tom', 'aaron', 'james', 'william', 'eric', 'brian',
  'christopher', 'roger', 'liam', 'andrew', 'brandon', 'tony', 'jason', 'matthew', 'joey', 'justin', 'russell',
  'kevin', 'gordon', 'lee', 'rocko', 'reed',
])

export function guessGender(voice: Pick<VoiceInfo, 'name'>): 'female' | 'male' | null {
  const name = voice.name.trim().toLowerCase()
  // Chrome's default English voice has no name hint but is female.
  if (name === 'google us english') return 'female'
  const words = name.split(/[^a-z]+/)
  if (words.some(word => FEMALE.has(word))) return 'female'
  if (words.some(word => MALE.has(word))) return 'male'
  return null
}

/** Indian English first, then British, then any English. Not English: -1, never used. */
function languageScore(lang: string): number {
  const tag = lang.replace('_', '-').toLowerCase()
  if (tag === 'en-in') return 12
  if (tag === 'en-gb') return 6
  if (tag.startsWith('en')) return 3
  return -1
}

/** The newer "natural" and online voices sound far less robotic. */
function qualityScore(voice: VoiceInfo): number {
  return /natural|neural|online|enhanced|premium|google/i.test(voice.name) ? 2 : 0
}

/**
 * Give each panellist a voice: the right gender first, then a voice nobody else has yet (so you
 * can tell them apart), then Indian English. With fewer voices than people, some share a voice,
 * and their different pitch and speed (from voiceProfile) still set them apart.
 */
export function assignVoices<V extends VoiceInfo>(voices: readonly V[], panel: readonly Character[]): Partial<Record<AiSpeaker, V>> {
  const english = voices.filter(voice => languageScore(voice.lang) >= 0)
  const uses = new Map<V, number>()
  const result: Partial<Record<AiSpeaker, V>> = {}

  for (const character of panel) {
    let best: V | undefined
    let bestScore = -Infinity
    for (const voice of english) {
      const gender = guessGender(voice)
      const genderScore = gender === character.voiceProfile.gender ? 100 : gender === null ? 40 : 0
      const used = uses.get(voice) ?? 0
      const score = genderScore + (used === 0 ? 20 : -10 * used) + languageScore(voice.lang) + qualityScore(voice)
      if (score > bestScore) {
        best = voice
        bestScore = score
      }
    }
    if (!best) break
    result[character.id] = best
    uses.set(best, (uses.get(best) ?? 0) + 1)
  }
  return result
}

/**
 * Cut a line into pieces of at most `maxChars`, at sentence ends where possible. Chrome stops
 * some voices after about 15 seconds of speech, so a long line is read as several short ones.
 */
export function splitForSpeech(text: string, maxChars = 200): string[] {
  const sentences = text.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+/).filter(Boolean)
  const pieces: string[] = []
  for (const sentence of sentences) {
    // A very long sentence: break it after commas or spaces.
    let rest = sentence
    while (rest.length > maxChars) {
      const window = rest.slice(0, maxChars)
      const cut = Math.max(window.lastIndexOf(', '), window.lastIndexOf('; '))
      const at = cut > maxChars / 3 ? cut + 1 : window.lastIndexOf(' ') > 0 ? window.lastIndexOf(' ') : maxChars
      pieces.push(rest.slice(0, at).trim())
      rest = rest.slice(at).trim()
    }
    if (!rest) continue
    // Short sentences go together, so the voice doesn't pause after every one.
    const last = pieces.at(-1)
    if (last !== undefined && last.length + 1 + rest.length <= maxChars && /[.!?]$/.test(last)) pieces[pieces.length - 1] = `${last} ${rest}`
    else pieces.push(rest)
  }
  return pieces
}

/** A generous guess at how long a line takes to say: about 14 characters a second at normal speed. */
export function estimateSpeechMs(text: string, rate: number): number {
  return Math.round((text.length / (14 * rate)) * 1000)
}
