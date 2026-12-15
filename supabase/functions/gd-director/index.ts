// gd-director: the hidden director of a live GD.
//
// The browser sends the recent transcript and the situation; one LLM call returns the next
// 1-3 lines for the AI panel as JSON. The reply is validated, lines with made-up statistics are
// dropped, and the GD rules are enforced in code. If the model returns something unusable it is asked
// once more, and after that a neutral moderator line is used so the discussion never stalls.

import { signedInUserId } from '../_shared/auth.ts'
import { chargeLlmRequest } from '../_shared/budget.ts'
import { AI_SPEAKERS, SPEAKER_NAMES, type DirectorResponse } from '../_shared/gd-contract.ts'
import { handlePreflight, json } from '../_shared/http.ts'
import { generate } from '../_shared/llm.ts'
import { buildSystemPrompt, buildUserPrompt } from './prompt.ts'
import { dropMadeUpStats } from './stats.ts'
import { applyDirectorRules, fallbackTurns, parseDirectorRequest, parseDirectorTurns } from './turns.ts'

/** Tells Gemini the exact JSON shape, so it rarely returns anything else. */
const TURNS_SCHEMA = {
  type: 'object',
  properties: {
    turns: {
      type: 'array',
      minItems: 1,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          // The panel's letters (A-E), as the prompt names them. turns.ts maps them back to the stored ids.
          speaker: { type: 'string', enum: AI_SPEAKERS.map(id => SPEAKER_NAMES[id]) },
          message: { type: 'string' },
          interruptsUser: { type: 'boolean' },
          invitesUser: { type: 'boolean' },
        },
        required: ['speaker', 'message', 'interruptsUser', 'invitesUser'],
      },
    },
  },
  required: ['turns'],
}

const ATTEMPTS = 2

Deno.serve(async req => {
  const preflight = handlePreflight(req)
  if (preflight) return preflight
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  const userId = await signedInUserId(req)
  if (!userId) return json({ error: 'Log in to use the GD panel' }, 401)

  const parsed = parseDirectorRequest(await req.json().catch(() => null))
  if (!parsed.ok) return json({ error: parsed.error }, 400)
  const request = parsed.value

  // Over today's request budget: answer like a rate limit, so the room shows "The panel is
  // thinking…" and retries later, and Gemini is never called.
  if (!(await chargeLlmRequest(userId))) {
    console.warn(`Request budget used up for user ${userId}`)
    return json({ status: 'rate_limited', retryAfterMs: 60_000 } satisfies DirectorResponse)
  }

  const system = buildSystemPrompt(request)
  const prompt = buildUserPrompt(request)

  for (let attempt = 1; attempt <= ATTEMPTS; attempt++) {
    const result = await generate({ system, prompt, maxOutputTokens: 800, temperature: 0.9, json: true, jsonSchema: TURNS_SCHEMA })

    if (!result.ok && result.kind === 'rate_limited') {
      return json({ status: 'rate_limited', retryAfterMs: result.retryAfterMs } satisfies DirectorResponse)
    }
    if (!result.ok) {
      console.error(`Director attempt ${attempt} failed: HTTP ${result.status} ${result.message}`)
      continue
    }

    const turns = parseDirectorTurns(result.text)
    if (turns) {
      // A line that states a statistic nobody in the room gave is dropped: a student might repeat it.
      const { kept, dropped } = dropMadeUpStats(turns, request)
      for (const turn of dropped) console.warn(`Dropped a made-up statistic from ${turn.speaker}: ${turn.message.slice(0, 200)}`)
      const ruled = applyDirectorRules(kept, request)
      // Conclusions may be empty, but not because every line was dropped: then ask again.
      if (ruled.length > 0 || (request.reason === 'conclusions' && dropped.length === 0)) {
        return json({ status: 'ok', turns: ruled, source: 'llm' } satisfies DirectorResponse)
      }
    }
    console.warn(`Director attempt ${attempt} returned no usable turns: ${result.text.slice(0, 300)}`)
  }

  const fallback = applyDirectorRules(fallbackTurns(request), request)
  return json({ status: 'ok', turns: fallback, source: 'fallback' } satisfies DirectorResponse)
})
