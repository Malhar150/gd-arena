// Pure logic for the director: check the browser's request, turn the model's reply into
// safe, valid turns, and enforce the GD rules in code rather than trusting the model.
// No Deno APIs here, so the unit tests can run it directly.

import {
  AI_SPEAKERS,
  DIFFICULTIES,
  DURATIONS_MINUTES,
  LIMITS,
  SPEAKER_NAMES,
  type AiSpeaker,
  type DirectorReason,
  type DirectorRequest,
  type DirectorTurn,
  type Speaker,
  type TimeCheck,
  type TranscriptLine,
} from '../_shared/gd-contract.ts'

type Result<T> = { ok: true; value: T } | { ok: false; error: string }

const REASONS: readonly DirectorReason[] = ['open_floor', 'continue', 'user_spoke', 'user_typing', 'conclusions']
const TIME_CHECKS: readonly TimeCheck[] = ['none', 'halfway', 'wrap_up']
const SPEAKERS: readonly Speaker[] = [...AI_SPEAKERS, 'user']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isOneOf<T>(list: readonly T[], value: unknown): value is T {
  return list.includes(value as T)
}

function clampInt(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, Math.round(value)))
}

/** Validate the request body. Anything malformed is rejected rather than guessed at. */
export function parseDirectorRequest(body: unknown): Result<DirectorRequest> {
  if (!isRecord(body)) return { ok: false, error: 'Body must be a JSON object' }

  const topic = typeof body.topic === 'string' ? body.topic.trim() : ''
  if (topic.length < 3 || topic.length > LIMITS.topicLength) return { ok: false, error: 'Invalid topic' }

  const userName = typeof body.userName === 'string' ? body.userName.trim().slice(0, LIMITS.userNameLength) : ''
  if (!userName) return { ok: false, error: 'Invalid userName' }

  if (!isOneOf(DIFFICULTIES, body.difficulty)) return { ok: false, error: 'Invalid difficulty' }
  if (!isOneOf(DURATIONS_MINUTES, body.durationMinutes)) return { ok: false, error: 'Invalid durationMinutes' }
  if (!isOneOf(REASONS, body.reason)) return { ok: false, error: 'Invalid reason' }
  if (!isOneOf(TIME_CHECKS, body.timeCheck)) return { ok: false, error: 'Invalid timeCheck' }

  if (!Array.isArray(body.transcript) || body.transcript.length > LIMITS.transcriptLines) {
    return { ok: false, error: 'Invalid transcript' }
  }
  const transcript: TranscriptLine[] = []
  for (const line of body.transcript) {
    if (!isRecord(line) || !isOneOf(SPEAKERS, line.speaker) || typeof line.content !== 'string') {
      return { ok: false, error: 'Invalid transcript line' }
    }
    const content = line.content.trim().slice(0, LIMITS.lineLength)
    if (content) transcript.push({ speaker: line.speaker, content })
  }

  const turnCounts = {} as Record<Speaker, number>
  for (const speaker of SPEAKERS) {
    turnCounts[speaker] = (isRecord(body.turnCounts) && clampInt(body.turnCounts[speaker], 0, 10_000)) || 0
  }

  const secondsLeft = clampInt(body.secondsLeft, 0, 15 * 60)
  const userSilentTurns = clampInt(body.userSilentTurns, 0, 10_000)
  const userTypingSeconds = clampInt(body.userTypingSeconds, 0, 3_600)
  const maxTurns = clampInt(body.maxTurns, 1, LIMITS.maxTurns)
  if (secondsLeft === null || userSilentTurns === null || userTypingSeconds === null || maxTurns === null) {
    return { ok: false, error: 'Invalid numbers' }
  }

  return {
    ok: true,
    value: {
      topic,
      difficulty: body.difficulty,
      durationMinutes: body.durationMinutes,
      userName,
      secondsLeft,
      reason: body.reason,
      timeCheck: body.timeCheck,
      transcript,
      turnCounts,
      userSilentTurns,
      inviteUser: body.inviteUser === true,
      userTypingSeconds,
      maxTurns,
    },
  }
}

/** Models sometimes wrap JSON in ```json fences or add a sentence around it. Pull out the JSON part. */
function extractJson(text: string): unknown {
  const unfenced = text.replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '')
  try {
    return JSON.parse(unfenced)
  } catch {
    const start = unfenced.search(/[[{]/)
    const end = Math.max(unfenced.lastIndexOf('}'), unfenced.lastIndexOf(']'))
    if (start === -1 || end <= start) return undefined
    try {
      return JSON.parse(unfenced.slice(start, end + 1))
    } catch {
      return undefined
    }
  }
}

/** The model names speakers by letter ("B"); older replies used the ids ("vikram"). Either maps to the id. */
function toSpeakerId(raw: string): AiSpeaker | null {
  const value = raw.trim().toLowerCase()
  if (isOneOf(AI_SPEAKERS, value)) return value
  return AI_SPEAKERS.find(id => SPEAKER_NAMES[id].toLowerCase() === value) ?? null
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/**
 * Remove a leading "B:", "**B**:" or "Vikram:" the model may add despite instructions. A colon is required,
 * so a line that merely starts with the letter ("A-grade colleges...") is left alone.
 */
const SPEAKER_PREFIX = new RegExp(
  `^\\s*\\**\\s*(?:${[...AI_SPEAKERS, ...Object.values(SPEAKER_NAMES)].map(escapeRegExp).join('|')})\\s*\\**\\s*:\\s*`,
  'i',
)
function stripSpeakerPrefix(message: string): string {
  return message.replace(SPEAKER_PREFIX, '').trim()
}

/**
 * Turn the model's raw text into valid turns, or null if nothing usable came back.
 * Accepts {"turns":[...]}, a bare array, or a single turn object.
 */
export function parseDirectorTurns(text: string): DirectorTurn[] | null {
  const data = extractJson(text)
  const rawTurns: unknown[] = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.turns)
      ? data.turns
      : isRecord(data) && 'speaker' in data
        ? [data]
        : []

  const turns: DirectorTurn[] = []
  for (const raw of rawTurns) {
    if (!isRecord(raw)) continue
    const speaker = typeof raw.speaker === 'string' ? toSpeakerId(raw.speaker) : null
    if (!speaker) continue
    const message = typeof raw.message === 'string' ? stripSpeakerPrefix(raw.message).slice(0, LIMITS.turnLength) : ''
    if (!message) continue
    turns.push({
      speaker,
      message,
      interruptsUser: raw.interruptsUser === true,
      invitesUser: raw.invitesUser === true,
    })
  }
  return turns.length > 0 ? turns : null
}

/** The moderator's line for inviting the user in, used when the model forgot to. */
export function inviteLine(request: DirectorRequest): string {
  const userHasSpoken = request.turnCounts.user > 0
  return userHasSpoken
    ? `${request.userName}, let's hear from you again. Where do you stand on this now?`
    : `${request.userName}, we haven't heard from you yet. What's your take on this?`
}

/**
 * Enforce the rules in code, whatever the model returned:
 * - no speaker twice in a row, at most maxTurns lines;
 * - only a cut-in (user_typing) can interrupt the user, and the moderator never cuts in;
 * - conclusions come from participants, not the moderator, and invite nobody;
 * - when the browser says an invite is due, the batch ends with the moderator inviting the user;
 * - nothing is said after a line that invites the user, so they get the floor.
 */
export function applyDirectorRules(turns: DirectorTurn[], request: DirectorRequest): DirectorTurn[] {
  const lastSpeaker = request.transcript.at(-1)?.speaker
  let result: DirectorTurn[] = []

  for (const turn of turns) {
    const previous = result.at(-1)?.speaker ?? lastSpeaker
    if (turn.speaker === previous) continue
    if (request.reason === 'conclusions' && turn.speaker === 'ananya') continue
    result.push({ ...turn, interruptsUser: false, invitesUser: request.reason === 'conclusions' ? false : turn.invitesUser })
  }

  if (request.reason === 'user_typing') {
    // A cut-in matters more than variety: if the only candidate spoke last, let them cut in anyway.
    const cutIn = result.find(turn => turn.speaker !== 'ananya') ?? turns.find(turn => turn.speaker !== 'ananya')
    result = cutIn ? [{ ...cutIn, interruptsUser: true, invitesUser: false }] : []
  }

  const limit = request.reason === 'user_typing' ? 1 : request.reason === 'conclusions' ? 2 : request.maxTurns
  result = result.slice(0, limit)

  const inviteIndex = result.findIndex(turn => turn.invitesUser)
  if (inviteIndex !== -1) result = result.slice(0, inviteIndex + 1)

  const inviteDue = request.inviteUser && (request.reason === 'continue' || request.reason === 'open_floor')
  const invitedByModerator = result.some(turn => turn.invitesUser && turn.speaker === 'ananya')
  if (inviteDue && !invitedByModerator) {
    result = result.filter(turn => !turn.invitesUser).slice(0, Math.max(0, request.maxTurns - 1))
    if (result.at(-1)?.speaker === 'ananya') result.pop()
    result.push({ speaker: 'ananya', message: inviteLine(request), interruptsUser: false, invitesUser: true })
  }

  return result
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)]
}

/** A neutral moderator line, used when the model fails twice in a row. */
export function fallbackTurns(request: DirectorRequest, random: () => number = Math.random): DirectorTurn[] {
  if (request.reason === 'conclusions' || request.reason === 'user_typing') return []

  const lines: Record<'user_spoke' | 'open_floor' | 'continue', readonly string[]> = {
    user_spoke: [
      `Thank you, ${request.userName}. Would anyone like to respond to that point?`,
      `Interesting point, ${request.userName}. Let's build on it. Who wants to add or counter?`,
    ],
    open_floor: ['The floor is open. Anyone can initiate the discussion.'],
    continue: [
      "Let's keep going. Can someone bring in an angle we haven't covered yet?",
      "Good discussion so far. Let's also think about the other side of this.",
    ],
  }
  return [{ speaker: 'ananya', message: pick(lines[request.reason], random), interruptsUser: false, invitesUser: false }]
}
