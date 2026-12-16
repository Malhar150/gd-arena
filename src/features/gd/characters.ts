// How each participant looks and sounds in the room.
// Their personalities (what they say) live on the server, in the director's prompt.

import { SPEAKER_NAMES, type AiSpeaker, type Speaker } from './contract'

/**
 * How a panellist sounds when their lines are read aloud (see features/gd/voice). The browser's
 * voices are picked by language and gender; pitch and rate keep two people who share a voice apart.
 */
export interface VoiceProfile {
  /** BCP 47 language tag for the speech voice. */
  lang: 'en-IN'
  gender: 'female' | 'male'
  /** 0.5 (low) to 2 (high); 1 is the voice's normal pitch. */
  pitch: number
  /** 0.5 (slow) to 2 (fast); 1 is normal speed. */
  rate: number
  /** How the voice should feel, for picking or prompting a TTS voice. */
  style: string
}

export interface Character {
  id: AiSpeaker
  name: string
  /** Short label shown under the name. */
  role: string
  /** One line shown on the setup screen. */
  blurb: string
  /** Tailwind classes for the avatar circle. */
  avatarClass: string
  /** Tailwind class for the name text. */
  nameClass: string
  /** Spotlight colour on the setup screen. */
  spotlight: string
  voiceProfile: VoiceProfile
}

export const CHARACTERS: Record<AiSpeaker, Character> = {
  ananya: {
    id: 'ananya',
    name: SPEAKER_NAMES.ananya,
    role: 'Moderator',
    blurb: 'Opens the GD, keeps time and makes sure quiet people get a turn, including you.',
    avatarClass: 'bg-indigo-500/20 text-indigo-200 ring-indigo-400/40',
    nameClass: 'text-indigo-300',
    spotlight: 'rgba(99, 102, 241, 0.25)',
    voiceProfile: { lang: 'en-IN', gender: 'female', pitch: 1.05, rate: 0.95, style: 'calm, warm, measured' },
  },
  vikram: {
    id: 'vikram',
    name: SPEAKER_NAMES.vikram,
    role: 'The aggressive one',
    blurb: 'Strong opinions, cuts people off and goes straight after weak points, yours too.',
    avatarClass: 'bg-rose-500/20 text-rose-200 ring-rose-400/40',
    nameClass: 'text-rose-300',
    spotlight: 'rgba(244, 63, 94, 0.25)',
    voiceProfile: { lang: 'en-IN', gender: 'male', pitch: 0.9, rate: 1.15, style: 'loud, confident, fast' },
  },
  arjun: {
    id: 'arjun',
    name: SPEAKER_NAMES.arjun,
    role: 'The data guy',
    blurb: 'Breaks every point into parts and argues from causes, costs and real examples, never made-up numbers.',
    avatarClass: 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/40',
    nameClass: 'text-emerald-300',
    spotlight: 'rgba(16, 185, 129, 0.25)',
    voiceProfile: { lang: 'en-IN', gender: 'male', pitch: 1, rate: 1, style: 'precise, analytical, even' },
  },
  meera: {
    id: 'meera',
    name: SPEAKER_NAMES.meera,
    role: 'The quiet one',
    blurb: 'Rarely speaks. When she does, it is short and sharp.',
    avatarClass: 'bg-fuchsia-500/20 text-fuchsia-200 ring-fuchsia-400/40',
    nameClass: 'text-fuchsia-300',
    spotlight: 'rgba(217, 70, 239, 0.25)',
    voiceProfile: { lang: 'en-IN', gender: 'female', pitch: 1.1, rate: 0.9, style: 'soft, thoughtful, deliberate' },
  },
  kabir: {
    id: 'kabir',
    name: SPEAKER_NAMES.kabir,
    role: 'The off-topic one',
    blurb: 'Friendly, but drifts into tangents. Practise pulling the group back on track.',
    avatarClass: 'bg-amber-500/20 text-amber-200 ring-amber-400/40',
    nameClass: 'text-amber-300',
    spotlight: 'rgba(245, 158, 11, 0.25)',
    voiceProfile: { lang: 'en-IN', gender: 'male', pitch: 1.05, rate: 1.1, style: 'chatty, casual, upbeat' },
  },
}

export const PANEL: Character[] = Object.values(CHARACTERS)

export const USER_STYLE = {
  avatarClass: 'bg-violet-500/25 text-violet-100 ring-violet-400/50',
  nameClass: 'text-violet-300',
}

export function speakerName(speaker: Speaker, userName: string): string {
  return speaker === 'user' ? userName : CHARACTERS[speaker].name
}
