// Timing rules for the live room, and the moderator's fixed lines.
// All the "how fast does the panel move" numbers live here, so they are easy to tune.

import type { Difficulty, DurationMinutes } from '../contract'

export interface Pace {
  /** After the moderator opens, how long the panel waits for the user to start first. */
  openingWaitMs: number
  /** After someone invites the user, how long the panel waits for them. */
  waitAfterInviteMs: number
  /** Easy only: the panel holds back while the user is typing, for up to this long. */
  politeHoldMs: number
  /** Chance that someone cuts in once the user has typed for CUT_IN_AFTER_TYPING_SECONDS. */
  cutInChance: number
  /** Multiplies the gap between AI lines. */
  staggerScale: number
}

export const PACE: Record<Difficulty, Pace> = {
  // Once you start typing after an invitation, the wait stretches (see GdEngine.setUserTyping),
  // so these only decide how soon the panel moves on when you stay silent.
  easy: { openingWaitMs: 12_000, waitAfterInviteMs: 12_000, politeHoldMs: 25_000, cutInChance: 0, staggerScale: 1.1 },
  medium: { openingWaitMs: 8_000, waitAfterInviteMs: 7_000, politeHoldMs: 0, cutInChance: 0.6, staggerScale: 1 },
  hard: { openingWaitMs: 5_000, waitAfterInviteMs: 5_000, politeHoldMs: 0, cutInChance: 1, staggerScale: 0.85 },
}

/** Never ask the director more often than this, to stay inside the free-tier rate limit. */
export const MIN_DIRECTOR_GAP_MS = 4_000
/** After the user sends a message, wait briefly in case they send another before the panel replies. */
export const USER_REPLY_DEBOUNCE_MS = 1_200
/** How long the user has to write their conclusion once invited... */
export const CONCLUSION_WINDOW_MS = 60_000
/** ...plus this much extra if they are still typing when it runs out. */
export const CONCLUSION_TYPING_GRACE_MS = 30_000
/** If the panel's conclusions take longer than this, invite the user anyway. */
export const PANEL_CONCLUSIONS_TIMEOUT_MS = 20_000
/** The moderator nudges everyone to wrap up when this many seconds are left. */
export const WRAP_UP_AT_SECONDS: Record<DurationMinutes, number> = { 5: 60, 10: 90, 15: 120 }

/** Shortest time a "typing…" indicator is shown before a line appears. */
export const MIN_TYPING_MS = 1_000

/** Gap between two AI lines: 1.5 to 4 seconds, longer for longer lines, a little quicker on Hard. */
export function staggerMs(message: string, difficulty: Difficulty, random: () => number): number {
  const words = message.trim().split(/\s+/).length
  const gap = (1_500 + words * 60 + random() * 800) * PACE[difficulty].staggerScale
  return Math.round(Math.min(4_000, Math.max(1_500, gap)))
}

/**
 * With voices on: the pause between one panellist finishing and the next one starting. People who
 * have just heard a point answer quickly, so this is much shorter than the reading gap above.
 */
export function spokenGapMs(difficulty: Difficulty, random: () => number): number {
  return Math.round((600 + random() * 700) * PACE[difficulty].staggerScale)
}

/** If the voice never says a line has finished, the panel carries on after this long anyway. */
export const MAX_SPEAKING_MS = 90_000

export const SCRIPT = {
  opening: (topic: string, minutes: number) =>
    `Good morning, everyone. Today's topic is "${topic}". We have ${minutes} minutes. The floor is open, anyone can initiate.`,
  askForConclusions: () => "That's time, everyone. Let's start wrapping up. Could we have a few quick conclusions?",
  inviteUserToConclude: (userName: string) => `${userName}, would you like to conclude for us?`,
  closing: () => 'Thank you, everyone. That brings our discussion to a close. Well discussed!',
  endedEarly: () => "Alright, let's stop here. Thank you, everyone.",
}
