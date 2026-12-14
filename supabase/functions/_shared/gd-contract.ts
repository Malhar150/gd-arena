// The contract between the browser and the gd-director Edge Function.
//
// Both sides import this one file (the app through tsconfig.app.json, the Edge Function
// through Deno), so the request and response shapes can never drift apart.
// Keep it to plain types and constants: no Deno or browser APIs in here.

// The ids are the panel's original names. They are stored with every saved message, so they stay as
// they are; what people see (in the app, and in what the AI writes) is the letter in SPEAKER_NAMES.
export const AI_SPEAKERS = ['ananya', 'vikram', 'arjun', 'meera', 'kabir'] as const
export type AiSpeaker = (typeof AI_SPEAKERS)[number]
export type Speaker = AiSpeaker | 'user'

/** What each panellist is called on screen and in the AI's lines, like candidates on a real GD sheet. */
export const SPEAKER_NAMES: Record<AiSpeaker, string> = {
  ananya: 'A',
  vikram: 'B',
  arjun: 'C',
  meera: 'D',
  kabir: 'E',
}

export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export type Difficulty = (typeof DIFFICULTIES)[number]

export const DURATIONS_MINUTES = [5, 10, 15] as const
export type DurationMinutes = (typeof DURATIONS_MINUTES)[number]

/** Why the browser is asking the director for more lines. */
export type DirectorReason =
  /** The moderator opened the floor and nobody has started yet. */
  | 'open_floor'
  /** Keep the discussion going. */
  | 'continue'
  /** The user just sent a message: the panel must react to it. */
  | 'user_spoke'
  /** The user has been typing for a long time (Medium/Hard): someone cuts in. */
  | 'user_typing'
  /** Time is up: participants give short conclusions. */
  | 'conclusions'

/** A one-off nudge for the moderator, sent once when the GD crosses a time mark. */
export type TimeCheck = 'none' | 'halfway' | 'wrap_up'

export interface TranscriptLine {
  speaker: Speaker
  content: string
}

export interface DirectorRequest {
  topic: string
  difficulty: Difficulty
  durationMinutes: DurationMinutes
  userName: string
  secondsLeft: number
  reason: DirectorReason
  timeCheck: TimeCheck
  /** The most recent lines, oldest first (at most LIMITS.transcriptLines). */
  transcript: TranscriptLine[]
  /** How many times each speaker has spoken in the whole GD so far. */
  turnCounts: Record<Speaker, number>
  /** AI lines since the user last spoke (or since the start, if they never have). */
  userSilentTurns: number
  /** The browser decided it is time for the moderator to invite the user in. */
  inviteUser: boolean
  /** How long the user has been typing an unsent message, in seconds (0 when not typing). */
  userTypingSeconds: number
  /** Upper bound on the number of lines to return (1 to LIMITS.maxTurns). */
  maxTurns: number
}

/** One line spoken by an AI participant. */
export interface DirectorTurn {
  speaker: AiSpeaker
  message: string
  /** The line cuts the user off while they are still typing. */
  interruptsUser: boolean
  /** The line directly asks the user to speak. */
  invitesUser: boolean
}

export type DirectorResponse =
  | { status: 'ok'; turns: DirectorTurn[]; source: 'llm' | 'fallback' }
  | { status: 'rate_limited'; retryAfterMs: number }

export const LIMITS = {
  topicLength: 200,
  userNameLength: 60,
  lineLength: 1000,
  transcriptLines: 24,
  maxTurns: 3,
  /** Longest line the director may return. */
  turnLength: 600,
} as const

/** The moderator invites a silent user after this many AI lines... */
export const FIRST_INVITE_AFTER_SILENT_TURNS = 4
/** ...and, if they stay silent after being invited, again after this many. */
export const REPEAT_INVITE_AFTER_SILENT_TURNS = 8

/** On Medium/Hard, typing for this long without sending lets someone cut in. */
export const CUT_IN_AFTER_TYPING_SECONDS = 20
