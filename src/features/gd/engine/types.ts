import type { AiSpeaker, Difficulty, DirectorRequest, DirectorResponse, DurationMinutes, Speaker } from '../contract'

/** Where a line came from. "script" lines are the moderator's fixed lines (opening, closing). */
export type MessageSource = 'user' | 'llm' | 'fallback' | 'script'

/** Extra facts about a message, stored in gd_messages.flags. */
export interface MessageFlags {
  source: MessageSource
  /** An AI line that cut the user off while they were typing. */
  interruptsUser?: boolean
  /** A line that directly asked the user to speak. */
  invitesUser?: boolean
  /** The user's message in the conclusion round. */
  isConclusion?: boolean
  /** The user's message came (at least partly) from the microphone, turned into text by the browser. */
  spoken?: boolean
}

export interface ChatMessage {
  /** Local id for React keys; the database assigns its own. */
  id: string
  speaker: Speaker
  content: string
  flags: MessageFlags
  /** When it appeared, in ms since the epoch. */
  at: number
}

export type EndReason = 'time_up' | 'user_ended'

/**
 * discussion      → the main GD.
 * conclusions     → time is up: the moderator asks for conclusions and a couple of panelists give theirs.
 * user_conclusion → the user's one chance to conclude.
 * ending          → the moderator's closing line is on its way.
 * ended           → saved and over.
 */
export type GdPhase = 'discussion' | 'conclusions' | 'user_conclusion' | 'ending' | 'ended'

export interface GdSettings {
  topic: string
  difficulty: Difficulty
  durationMinutes: DurationMinutes
  userName: string
  /** When the GD started, in ms since the epoch. */
  startedAt: number
}

/** Everything the room UI needs to draw itself. A new object every time something changes. */
export interface GdSnapshot {
  phase: GdPhase
  messages: readonly ChatMessage[]
  /** Who is "typing" the next line, for the typing indicator. */
  typingSpeaker: AiSpeaker | null
  /** The model is rate limited: show "The panel is thinking…". */
  panelThinking: boolean
  /** The director could not be reached twice in a row. */
  connectionProblem: boolean
  /** At least one message could not be saved. */
  saveProblem: boolean
  secondsLeft: number
  /** Countdown for the user's conclusion, once they have been invited to conclude. */
  conclusionSecondsLeft: number | null
  endReason: EndReason | null
}

/** What the engine needs from the outside world. Injected, so tests can fake all of it. */
export interface GdEngineDeps {
  callDirector(request: DirectorRequest): Promise<DirectorResponse>
  saveMessage(message: ChatMessage): Promise<void>
  endSession(reason: EndReason): Promise<void>
  now?: () => number
  random?: () => number
}
