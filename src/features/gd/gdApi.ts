// Everything the GD screens read from or write to Supabase. Row Level Security makes sure each
// call only ever touches the signed-in user's own sessions and messages.

import type { Json, Tables } from '../../lib/database.types'
import { supabase } from '../../lib/supabase'
import {
  AI_SPEAKERS,
  DIFFICULTIES,
  DURATIONS_MINUTES,
  type Difficulty,
  type DirectorRequest,
  type DirectorResponse,
  type DurationMinutes,
  type Speaker,
} from './contract'
import type { ChatMessage, EndReason, MessageFlags, MessageSource } from './engine/types'
import type { GdAllowance } from './allowance'
import { SCORE_CATEGORIES, type JudgeResponse, type ScoreCategory, type Scorecard } from './scorecard'

export interface GdSession {
  id: string
  topic: string
  difficulty: Difficulty
  durationMinutes: DurationMinutes
  status: 'live' | 'ended'
  endReason: EndReason | null
  startedAt: string
  endedAt: string | null
  overallScore: number | null
}

export interface NewSession {
  topic: string
  difficulty: Difficulty
  durationMinutes: DurationMinutes
}

const SPEAKERS: readonly string[] = [...AI_SPEAKERS, 'user']
const SOURCES: readonly string[] = ['user', 'llm', 'fallback', 'script']

function toSession(row: Tables<'gd_sessions'>): GdSession {
  // The database's check constraints guarantee these values; the casts only tell TypeScript.
  if (!DIFFICULTIES.includes(row.difficulty as Difficulty)) throw new Error(`Unexpected difficulty ${row.difficulty}`)
  if (!DURATIONS_MINUTES.includes(row.duration_minutes as DurationMinutes)) throw new Error('Unexpected duration')
  return {
    id: row.id,
    topic: row.topic,
    difficulty: row.difficulty as Difficulty,
    durationMinutes: row.duration_minutes as DurationMinutes,
    status: row.status === 'ended' ? 'ended' : 'live',
    endReason: row.end_reason === 'time_up' || row.end_reason === 'user_ended' ? row.end_reason : null,
    startedAt: row.started_at,
    endedAt: row.ended_at,
    overallScore: row.overall_score,
  }
}

function toFlags(json: Json): MessageFlags {
  const raw = typeof json === 'object' && json !== null && !Array.isArray(json) ? json : {}
  const source = typeof raw.source === 'string' && SOURCES.includes(raw.source) ? (raw.source as MessageSource) : 'llm'
  return {
    source,
    ...(raw.interruptsUser === true ? { interruptsUser: true } : {}),
    ...(raw.invitesUser === true ? { invitesUser: true } : {}),
    ...(raw.isConclusion === true ? { isConclusion: true } : {}),
    ...(raw.spoken === true ? { spoken: true } : {}),
  }
}

/**
 * Starts a GD. The database refuses it once the daily limit is reached: check the error with
 * isDailyLimitError from ./allowance.
 */
export async function createSession(input: NewSession): Promise<string> {
  const { data, error } = await supabase
    .from('gd_sessions')
    .insert({
      topic: input.topic.trim(),
      difficulty: input.difficulty,
      duration_minutes: input.durationMinutes,
      // The room's timer runs on this device's clock, so the start time comes from the same clock.
      // With the server's time instead, a laptop clock a few minutes off would end the GD early or late.
      started_at: new Date().toISOString(),
    })
    .select('id')
    .single()
  if (error) throw error
  return data.id
}

/** How many GDs the signed-in user can still start (see the add_daily_gd_limit migration). */
export async function fetchAllowance(): Promise<GdAllowance> {
  const { data, error } = await supabase.rpc('my_gd_allowance')
  if (error) throw error
  const row = data[0]
  if (!row) throw new Error('No allowance returned')
  // Null unless every GD is used up. The generated types can't tell that a function's column may be null.
  const nextUnlockAt: string | null = row.next_unlock_at
  return { limit: row.gd_limit, used: row.used, nextUnlockAt: nextUnlockAt ? new Date(nextUnlockAt) : null }
}

export async function fetchSession(id: string): Promise<GdSession | null> {
  const { data, error } = await supabase.from('gd_sessions').select('*').eq('id', id).maybeSingle()
  if (error) throw error
  return data ? toSession(data) : null
}

/** A GD in the dashboard history, with its five category scores once it has been scored. */
export interface GdHistoryItem extends GdSession {
  categoryScores: Record<ScoreCategory, number> | null
}

// One request for the whole history: each GD with just the five numbers from its scorecard
// (the reasons, quotes and tips stay in the database until a scorecard is opened).
const HISTORY_SELECT =
  '*, gd_scorecards(content:judgement->scores->content->score, clarity:judgement->scores->clarity->score, ' +
  'listening:judgement->scores->listening->score, leadership:judgement->scores->leadership->score, ' +
  'interruptions:judgement->scores->interruptions->score)'

function toCategoryScores(raw: unknown): Record<ScoreCategory, number> | null {
  if (typeof raw !== 'object' || raw === null) return null
  const scores = raw as Record<string, unknown>
  // Scorecards saved as "not scored" have no category scores.
  if (!SCORE_CATEGORIES.every(c => typeof scores[c] === 'number')) return null
  return Object.fromEntries(SCORE_CATEGORIES.map(c => [c, scores[c]])) as Record<ScoreCategory, number>
}

/** Escapes % and _ so a topic can be matched with ILIKE as plain text. */
const likeLiteral = (text: string) => text.replace(/[\\%_]/g, char => `\\${char}`)

/**
 * The signed-in user's most recent scored GD on the same topic (ignoring capital letters) that started
 * before this one, or null if this is their first scored try at it.
 */
export async function fetchPreviousTry(gd: Pick<GdSession, 'id' | 'topic' | 'startedAt'>): Promise<GdHistoryItem | null> {
  const { data, error } = await supabase
    .from('gd_sessions')
    .select(HISTORY_SELECT)
    .ilike('topic', likeLiteral(gd.topic))
    .eq('status', 'ended')
    .not('overall_score', 'is', null)
    .lt('started_at', gd.startedAt)
    .neq('id', gd.id)
    .order('started_at', { ascending: false })
    .limit(1)
  if (error) throw error
  const rows = data as unknown as (Tables<'gd_sessions'> & { gd_scorecards: unknown })[]
  const row = rows[0]
  return row ? { ...toSession(row), categoryScores: toCategoryScores(row.gd_scorecards) } : null
}

/** The signed-in user's GDs, newest first. */
export async function fetchHistory(limit = 100): Promise<GdHistoryItem[]> {
  const { data, error } = await supabase
    .from('gd_sessions')
    .select(HISTORY_SELECT)
    .order('started_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  // HISTORY_SELECT is built from several strings, so supabase-js cannot infer the row type from it.
  const rows = data as unknown as (Tables<'gd_sessions'> & { gd_scorecards: unknown })[]
  return rows.map(row => ({ ...toSession(row), categoryScores: toCategoryScores(row.gd_scorecards) }))
}

export async function fetchMessages(sessionId: string): Promise<ChatMessage[]> {
  const { data, error } = await supabase
    .from('gd_messages')
    .select('id, speaker, content, flags, created_at')
    .eq('session_id', sessionId)
    .order('id')
  if (error) throw error
  return data
    .filter(row => SPEAKERS.includes(row.speaker))
    .map(row => ({
      id: String(row.id),
      speaker: row.speaker as Speaker,
      content: row.content,
      flags: toFlags(row.flags),
      at: new Date(row.created_at).getTime(),
    }))
}

export async function saveMessage(sessionId: string, message: ChatMessage): Promise<void> {
  const { error } = await supabase.from('gd_messages').insert({
    session_id: sessionId,
    speaker: message.speaker,
    content: message.content,
    flags: { ...message.flags },
  })
  if (error) throw error
}

export async function endSession(sessionId: string, reason: EndReason): Promise<void> {
  const { error } = await supabase
    .from('gd_sessions')
    .update({ status: 'ended', end_reason: reason, ended_at: new Date().toISOString() })
    .eq('id', sessionId)
    .eq('status', 'live')
  if (error) throw error
}

export async function callDirector(request: DirectorRequest): Promise<DirectorResponse> {
  // Local development can use a canned panel (VITE_MOCK_DIRECTOR=true) to save Gemini quota.
  // import.meta.env.DEV is false in production builds, so this branch is removed from them.
  if (import.meta.env.DEV && import.meta.env.VITE_MOCK_DIRECTOR === 'true') {
    const { mockDirector } = await import('./mockDirector')
    return mockDirector(request)
  }

  const { data, error } = await supabase.functions.invoke<DirectorResponse>('gd-director', { body: request })
  if (error) throw error
  if (!data || (data.status !== 'ok' && data.status !== 'rate_limited')) throw new Error('Unexpected director response')
  return data
}

// ---- Scorecards -------------------------------------------------------------------------------

function toScorecard(row: Tables<'gd_scorecards'>): Scorecard {
  // Only the gd-judge Edge Function writes this table; a quick shape check guards against old rows.
  const judgement = row.judgement as unknown as Scorecard['judgement']
  const metrics = row.metrics as unknown as Scorecard['metrics']
  if (metrics?.version !== 1 || (judgement?.status !== 'scored' && judgement?.status !== 'not_enough_speech')) {
    throw new Error('This scorecard was saved in a format this version of the app cannot read')
  }
  return { sessionId: row.session_id, metrics, judgement, createdAt: row.created_at }
}

/** The saved scorecard, or null if this GD has not been judged yet. */
export async function fetchScorecard(sessionId: string): Promise<Scorecard | null> {
  const { data, error } = await supabase.from('gd_scorecards').select('*').eq('session_id', sessionId).maybeSingle()
  if (error) throw error
  return data ? toScorecard(data) : null
}

/** Judge calls already in flight, so a double render (React StrictMode) never pays for two LLM calls. */
const judging = new Map<string, Promise<JudgeResponse>>()

/** Asks the gd-judge Edge Function to score a finished GD. Safe to call again: it returns the saved one. */
export function requestScorecard(sessionId: string): Promise<JudgeResponse> {
  const inFlight = judging.get(sessionId)
  if (inFlight) return inFlight

  const call = (async () => {
    const { data, error } = await supabase.functions.invoke<JudgeResponse>('gd-judge', { body: { sessionId } })
    if (error) throw new Error(await functionErrorMessage(error))
    if (!data || (data.status !== 'ok' && data.status !== 'rate_limited')) throw new Error('Unexpected judge response')
    return data
  })().finally(() => judging.delete(sessionId))

  judging.set(sessionId, call)
  return call
}

/** Edge Functions answer errors with {"error": "..."}; show that message rather than "non-2xx status". */
async function functionErrorMessage(error: unknown): Promise<string> {
  const context = (error as { context?: unknown }).context
  if (context instanceof Response) {
    const body = await context.json().catch(() => null)
    if (typeof body?.error === 'string') return body.error
  }
  return error instanceof Error ? error.message : 'Something went wrong'
}
