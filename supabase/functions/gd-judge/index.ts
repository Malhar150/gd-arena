// gd-judge: turns a finished GD into a scorecard.
//
// 1. Reads the session and transcript as the signed-in user, so RLS proves they own it.
// 2. Measures the numbers in code (share of words, turns, fillers, ...).
// 3. Makes one LLM call for the judgement, checks it (scores in range, quotes word for word),
//    and asks once more if the reply is unusable.
// 4. Saves it with the secret key, because the browser is never allowed to write a score.
//
// Calling it again for the same GD returns the saved scorecard without another LLM call.

import { handlePreflight, json } from '../_shared/http.ts'
import { generate, MODEL } from '../_shared/llm.ts'
import { MIN_WORDS_TO_JUDGE, type Judgement, type JudgeResponse, type Scorecard } from '../_shared/scorecard.ts'
import { adminClient, userClient } from '../_shared/supabase.ts'
import { buildJudgePrompt, buildJudgeSystemPrompt, JUDGEMENT_SCHEMA, notEnoughSpeechTips, parseJudgement } from './judge.ts'
import { computeMetrics, type TranscriptMessage } from './metrics.ts'

/** The judge can use a different model from the director: it runs once per GD, so speed matters less. */
const JUDGE_MODEL = Deno.env.get('GEMINI_JUDGE_MODEL') ?? MODEL
const ATTEMPTS = 2
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type FlagsJson = { interruptsUser?: unknown; invitesUser?: unknown; isConclusion?: unknown } | null

function toTranscript(row: { id: number; speaker: string; content: string; flags: unknown; created_at: string }): TranscriptMessage {
  const flags = (typeof row.flags === 'object' ? row.flags : null) as FlagsJson
  return {
    id: row.id,
    speaker: row.speaker,
    content: row.content,
    flags: {
      interruptsUser: flags?.interruptsUser === true,
      invitesUser: flags?.invitesUser === true,
      isConclusion: flags?.isConclusion === true,
    },
    createdAt: row.created_at,
  }
}

function toScorecard(row: { session_id: string; metrics: unknown; judgement: unknown; created_at: string }): Scorecard {
  return {
    sessionId: row.session_id,
    metrics: row.metrics as Scorecard['metrics'],
    judgement: row.judgement as Judgement,
    createdAt: row.created_at,
  }
}

Deno.serve(async req => {
  const preflight = handlePreflight(req)
  if (preflight) return preflight
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const body = await req.json().catch(() => null)
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : ''
  if (!UUID.test(sessionId)) return json({ error: 'sessionId must be a GD session id' }, 400)

  const db = userClient(req)
  const admin = adminClient()

  // RLS returns nothing for someone else's session, so "not found" also covers "not yours".
  const { data: session, error: sessionError } = await db
    .from('gd_sessions')
    .select('id, user_id, topic, difficulty, duration_minutes, status, end_reason')
    .eq('id', sessionId)
    .maybeSingle()
  if (sessionError) return json({ error: sessionError.message }, 500)
  if (!session) return json({ error: 'GD not found' }, 404)
  if (session.status !== 'ended') return json({ error: 'This GD has not ended yet' }, 409)

  const existing = await admin.from('gd_scorecards').select('*').eq('session_id', sessionId).maybeSingle()
  if (existing.error) return json({ error: existing.error.message }, 500)
  if (existing.data) return json({ status: 'ok', scorecard: toScorecard(existing.data) } satisfies JudgeResponse)

  const [messagesResult, profileResult] = await Promise.all([
    db.from('gd_messages').select('id, speaker, content, flags, created_at').eq('session_id', sessionId).order('id'),
    db.from('profiles').select('display_name').eq('id', session.user_id).maybeSingle(),
  ])
  if (messagesResult.error) return json({ error: messagesResult.error.message }, 500)

  const messages = messagesResult.data.map(toTranscript)
  const metrics = computeMetrics(messages)
  const userName = profileResult.data?.display_name?.trim() || 'the candidate'

  let judgement: Judgement | null = null

  if (metrics.userWords < MIN_WORDS_TO_JUDGE) {
    judgement = { status: 'not_enough_speech', tips: notEnoughSpeechTips(metrics) }
  } else {
    const system = buildJudgeSystemPrompt(userName)
    const prompt = buildJudgePrompt({
      topic: session.topic,
      difficulty: session.difficulty,
      durationMinutes: session.duration_minutes,
      endedEarly: session.end_reason === 'user_ended',
      userName,
      messages,
      metrics,
    })

    for (let attempt = 1; attempt <= ATTEMPTS && !judgement; attempt++) {
      const started = Date.now()
      // Low temperature: the same GD should get roughly the same scores if judged twice.
      const result = await generate({
        system,
        prompt,
        maxOutputTokens: 2000,
        temperature: 0.3,
        json: true,
        jsonSchema: JUDGEMENT_SCHEMA,
        model: JUDGE_MODEL,
      })

      if (!result.ok && result.kind === 'rate_limited') {
        return json({ status: 'rate_limited', retryAfterMs: result.retryAfterMs } satisfies JudgeResponse)
      }
      if (!result.ok) {
        console.error(`Judge attempt ${attempt} failed: HTTP ${result.status} ${result.message}`)
        continue
      }

      judgement = parseJudgement(result.text, messages, JUDGE_MODEL)
      console.log(
        `Judge attempt ${attempt}: ${judgement ? 'ok' : 'unusable'} in ${Date.now() - started} ms, ` +
          `tokens in ${result.usage.inputTokens} out ${result.usage.outputTokens} thinking ${result.usage.thinkingTokens ?? 0}`,
      )
      if (!judgement) console.warn(`Unusable judge reply: ${result.text.slice(0, 400)}`)
    }
  }

  if (!judgement) return json({ error: 'The judge could not score this GD. Please try again.' }, 502)

  // If two tabs judged at the same time, the first save wins and both get the same scorecard.
  const saved = await admin
    .from('gd_scorecards')
    .upsert({ session_id: sessionId, metrics, judgement }, { onConflict: 'session_id', ignoreDuplicates: true })
  if (saved.error) return json({ error: saved.error.message }, 500)

  const stored = await admin.from('gd_scorecards').select('*').eq('session_id', sessionId).single()
  if (stored.error) return json({ error: stored.error.message }, 500)

  const finalJudgement = stored.data.judgement as Judgement
  const overall = finalJudgement.status === 'scored' ? finalJudgement.overall : null
  const scored = await admin.from('gd_sessions').update({ overall_score: overall }).eq('id', sessionId)
  if (scored.error) console.error(`Could not save overall_score: ${scored.error.message}`)

  return json({ status: 'ok', scorecard: toScorecard(stored.data) } satisfies JudgeResponse)
})
