// The contract between the browser and the gd-judge Edge Function, and the shape of a stored
// scorecard (gd_scorecards.metrics and gd_scorecards.judgement).
//
// Like gd-contract.ts, both sides import this file, so keep it to plain types and constants.

import type { AiSpeaker } from './gd-contract.ts'

/** The five things the judge scores, in the order the results page shows them. */
export const SCORE_CATEGORIES = ['content', 'clarity', 'listening', 'leadership', 'interruptions'] as const
export type ScoreCategory = (typeof SCORE_CATEGORIES)[number]

export const CATEGORY_LABELS: Record<ScoreCategory, string> = {
  content: 'Content',
  clarity: 'Clarity',
  listening: 'Listening',
  leadership: 'Leadership',
  interruptions: 'Handling interruptions',
}

/**
 * Below this many words you barely took part. You are still scored, as a real panel would, but every
 * category is capped at BRIEF_MAX_CATEGORY, the overall at BRIEF_MAX_OVERALL, and no moments are quoted.
 */
export const BRIEF_WORDS = 20
export const BRIEF_MAX_CATEGORY = 3
export const BRIEF_MAX_OVERALL = 20

export const isBrief = (metrics: Pick<GdMetrics, 'userWords'>): boolean => metrics.userWords < BRIEF_WORDS

/** Six people share the floor (five AI participants and you), so a fair share of turns is about one sixth. */
export const FAIR_SHARE_OF_TURNS = 1 / 6

/** Numbers measured from the transcript in code, never by the LLM. */
export interface GdMetrics {
  version: 1
  userWords: number
  totalWords: number
  /**
   * userWords / totalWords, from 0 to 1. Runs high by design: the AI participants speak in
   * 1-3 short sentences, so this is shown but never used on its own to call someone dominant.
   */
  shareOfWords: number
  userTurns: number
  /** userTurns / all messages, from 0 to 1: the fair way to compare your airtime with the panel's. */
  shareOfTurns: number
  /** Average words per message you sent. */
  averageWordsPerTurn: number
  /** How many times a participant cut in while you were typing. */
  timesInterrupted: number
  /** How many times the moderator asked you to speak. */
  timesInvited: number
  /** Whether you were the first to make a point after the moderator opened. */
  spokeFirst: boolean
  /** Whether you gave a conclusion when the moderator asked for one. */
  summarised: boolean
  fillerCount: number
  /** Each filler you used and how often, e.g. { basically: 3 }. */
  fillers: Record<string, number>
  /** Seconds from the moderator's opening to your first message; null if you never spoke. */
  firstSpokeAfterSeconds: number | null
}

export interface CategoryScore {
  /** 1 to 10. */
  score: number
  /** One or two sentences: the evidence from the discussion, and what would have scored higher. */
  reason: string
}

export interface Moment {
  /** gd_messages.id of the message the quote comes from. */
  messageId: number
  /** Copied word for word from that message (checked in code). */
  quote: string
  why: string
}

/** The panel line where speaking up would have helped you most, and what you could have said. */
export interface MissedChance {
  /** gd_messages.id of the panel line. */
  messageId: number
  speaker: AiSpeaker
  /** That line, word for word (shortened at a sentence end if long). */
  line: string
  /** A model answer you could have given right then, in your own voice. */
  answer: string
}

/** One thing to do differently next time, and a line you could say to do it. */
export interface Tip {
  advice: string
  /** Missing only if the judge left it out. */
  example?: string
}

export interface ScoredJudgement {
  status: 'scored'
  /** 0 to 100. */
  overall: number
  verdict: string
  scores: Record<ScoreCategory, CategoryScore>
  /** Left out when you said fewer than BRIEF_WORDS words: there is nothing to quote. */
  best?: Moment
  weakest?: Moment
  /** Missing in scorecards saved before it existed, or if the judge pointed at a line that doesn't exist. */
  missedChance?: MissedChance
  /** Exactly three. Scorecards saved before tips had example lines store plain strings. */
  tips: (Tip | string)[]
  model: string
}

/** Saved by the first version of the judge, which did not score GDs under 20 words. Kept so they still open. */
export interface UnscoredJudgement {
  status: 'not_enough_speech'
  tips: string[]
}

export type Judgement = ScoredJudgement | UnscoredJudgement

export interface Scorecard {
  sessionId: string
  metrics: GdMetrics
  judgement: Judgement
  createdAt: string
}

export interface JudgeRequest {
  sessionId: string
}

export type JudgeResponse =
  | { status: 'ok'; scorecard: Scorecard }
  /** Gemini is rate limited: try again after this long. */
  | { status: 'rate_limited'; retryAfterMs: number }
