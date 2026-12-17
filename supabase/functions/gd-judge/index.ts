// gd-judge: turns a finished GD into a scorecard.
//
// 1. Reads the session and transcript as the signed-in user, so RLS proves they own it.
// 2. Measures the numbers in code (share of words, turns, fillers, ...).
// 3. Makes one LLM call for the judgement, checks it (scores in range, quotes word for word),
//    and asks once more if the reply is unusable. Someone who barely spoke is still judged,
//    with low caps on every score, because staying silent is what a real panel would mark down.
// 4. Saves it with the secret key, because the browser is never allowed to write a score.
//
// Calling it again for the same GD returns the saved scorecard without another LLM call.
// Database reads happen in one parallel round trip, because each sequential query costs a few
// hundred milliseconds between the function and the database.

import { signedInUserId } from '../_shared/auth.ts'
import { handlePreflight, json } from '../_shared/http.ts'
import { generate, MODEL } from '../_shared/llm.ts'
import { isBrief, type Judgement, type JudgeResponse, type Scorecard } from '../_shared/scorecard.ts'
import { adminClient, userClient } from '../_shared/supabase.ts'
import { buildJudgePrompt, buildJudgeSystemPrompt, judgementSchema, parseJudgement } from './judge.ts'
import { computeMetrics, type TranscriptMessage } from './metrics.ts'

/** The judge can use a different model from the director: it runs once per GD, so speed matters less. */
const JUDGE_MODEL = Deno.env.get('GEMINI_JUDGE_MODEL') ?? MODEL
const ATTEMPTS = 2
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

type FlagsJson = { interruptsUser?: unknown; invitesUser?: unknown; isConclusion?: unknown; spoken?: unknown } | null

/** Supabase's Edge Runtime can finish work after the response has been sent. */
declare const EdgeRuntime: { waitUntil(work: Promise<unknown>): void } | undefined

function runAfterResponse(work: PromiseLike<unknown>): void {
  if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(Promise.resolve(work))
}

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
      spoken: flags?.spoken === true,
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
  if (!(await signedInUserId(req))) return json({ error: 'Log in to use the GD panel' }, 401)

  const body = await req.json().catch(() => null)
  const sessionId = typeof body?.sessionId === 'string' ? body.sessionId : ''
  if (!UUID.test(sessionId)) return json({ error: 'sessionId must be a GD session id' }, 400)

  const db = userClient(req)
  const admin = adminClient()

  // Everything the judge needs, in one round trip. RLS returns nothing for someone else's GD, so
  // "not found" also covers "not yours", and the profile read can only ever see the caller's own row.
  // The saved scorecard is read with the secret key, but only returned once the GD is proven to be theirs.
  const [sessionResult, existing, messagesResult, profileResult] = await Promise.all([
    db.from('gd_sessions').select('id, topic, difficulty, duration_minutes, status, end_reason').eq('id', sessionId).maybeSingle(),
    admin.from('gd_scorecards').select('*').eq('session_id', sessionId).maybeSingle(),
    db.from('gd_messages').select('id, speaker, content, flags, created_at').eq('session_id', sessionId).order('id'),
    db.from('profiles').select('display_name').maybeSingle(),
  ])
  const session = sessionResult.data
  if (sessionResult.error) return json({ error: sessionResult.error.message }, 500)
  if (!session) return json({ error: 'GD not found' }, 404)
  if (session.status !== 'ended') return json({ error: 'This GD has not ended yet' }, 409)

  if (existing.error) return json({ error: existing.error.message }, 500)
  if (existing.data) return json({ status: 'ok', scorecard: toScorecard(existing.data) } satisfies JudgeResponse)
  if (messagesResult.error) return json({ error: messagesResult.error.message }, 500)

  const messages = messagesResult.data.map(toTranscript)
  const metrics = computeMetrics(messages)
  const userName = profileResult.data?.display_name?.trim() || 'the candidate'

  const brief = isBrief(metrics)
  const system = buildJudgeSystemPrompt(userName, metrics)
  const prompt = buildJudgePrompt({
    topic: session.topic,
    difficulty: session.difficulty,
    durationMinutes: session.duration_minutes,
    endedEarly: session.end_reason === 'user_ended',
    userName,
    messages,
    metrics,
  })

  let judgement: Judgement | null = null
  for (let attempt = 1; attempt <= ATTEMPTS && !judgement; attempt++) {
    const started = Date.now()
    // Low temperature: the same GD should get roughly the same scores if judged twice.
    const result = await generate({
      system,
      prompt,
      maxOutputTokens: 3000,
      temperature: 0.3,
      json: true,
      jsonSchema: judgementSchema(brief),
      model: JUDGE_MODEL,
      // Nobody is mid-conversation on the results page, and GEMINI_JUDGE_MODEL may be a slower model.
      timeoutMs: 60_000,
    })

    if (!result.ok && result.kind === 'rate_limited') {
      return json({ status: 'rate_limited', retryAfterMs: result.retryAfterMs } satisfies JudgeResponse)
    }
    if (!result.ok) {
      console.error(`Judge attempt ${attempt} failed: HTTP ${result.status} ${result.message}`)
      continue
    }

    judgement = parseJudgement(result.text, messages, JUDGE_MODEL, brief)
    console.log(
      `Judge attempt ${attempt}: ${judgement ? 'ok' : 'unusable'} in ${Date.now() - started} ms, ` +
        `tokens in ${result.usage.inputTokens} out ${result.usage.outputTokens} thinking ${result.usage.thinkingTokens ?? 0}`,
    )
    if (!judgement) console.warn(`Unusable judge reply: ${result.text.slice(0, 400)}`)
  }

  if (!judgement) return json({ error: 'The judge could not score this GD. Please try again.' }, 502)

  // If two tabs judged at the same time, the first save wins and both get the same scorecard.
  const inserted = await admin
    .from('gd_scorecards')
    .upsert({ session_id: sessionId, metrics, judgement }, { onConflict: 'session_id', ignoreDuplicates: true })
    .select()
  if (inserted.error) return json({ error: inserted.error.message }, 500)

  let row = inserted.data[0]
  if (!row) {
    const stored = await admin.from('gd_scorecards').select('*').eq('session_id', sessionId).single()
    if (stored.error) return json({ error: stored.error.message }, 500)
    row = stored.data
  }

  // gd_sessions.overall_score is a copy for the dashboard; save it after answering, so nobody waits for it.
  const finalJudgement = row.judgement as Judgement
  const overall = finalJudgement.status === 'scored' ? finalJudgement.overall : null
  runAfterResponse(
    admin
      .from('gd_sessions')
      .update({ overall_score: overall })
      .eq('id', sessionId)
      .then(({ error }) => {
        if (error) console.error(`Could not save overall_score: ${error.message}`)
      }),
  )

  return json({ status: 'ok', scorecard: toScorecard(row) } satisfies JudgeResponse)
})
