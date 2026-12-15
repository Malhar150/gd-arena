// Health check: is the Gemini key set, which models can it use, and does one tiny call work?
// Only signed-in users can call it, and it never returns the key itself.
// Each call uses one request from the daily Gemini quota, and one from the caller's daily budget.

import { signedInUserId } from '../_shared/auth.ts'
import { chargeLlmRequest } from '../_shared/budget.ts'
import { handlePreflight, json } from '../_shared/http.ts'
import { generate, listModels, MODEL } from '../_shared/llm.ts'

Deno.serve(async req => {
  const preflight = handlePreflight(req)
  if (preflight) return preflight
  const userId = await signedInUserId(req)
  if (!userId) return json({ error: 'Log in to use the GD panel' }, 401)

  if (!Deno.env.get('GEMINI_API_KEY')) {
    return json({ ok: false, keyPresent: false, message: 'GEMINI_API_KEY secret is not set' }, 500)
  }
  if (!(await chargeLlmRequest(userId))) {
    return json({ ok: false, keyPresent: true, overBudget: true, message: 'This account has used its requests for today' }, 429)
  }

  const { listModels: wantModels = false, thinkingLevel, model } = await req.json().catch(() => ({}))

  const modelsStarted = Date.now()
  const models = wantModels ? await listModels().catch(error => [`could not list models: ${error.message}`]) : undefined
  const modelsMs = Date.now() - modelsStarted

  const generateStarted = Date.now()
  const test = await generate({
    system: 'You are a health check. Follow the instruction exactly.',
    prompt: 'Reply with exactly one word: ready',
    maxOutputTokens: 256,
    temperature: 0,
    thinkingLevel,
    model,
    // The health check is also used to time slower models, which can take up to a minute.
    timeoutMs: 60_000,
  })
  const generateMs = Date.now() - generateStarted

  return json({ ok: test.ok, keyPresent: true, model: model ?? MODEL, models, test, modelsMs, generateMs })
})
