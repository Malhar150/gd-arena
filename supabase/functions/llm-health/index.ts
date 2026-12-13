// Health check: is the Gemini key set, which models can it use, and does one tiny call work?
// Only signed-in users can call it, and it never returns the key itself.
// Each call uses one request from the daily Gemini quota.

import { signedInUserId } from '../_shared/auth.ts'
import { handlePreflight, json } from '../_shared/http.ts'
import { generate, listModels, MODEL } from '../_shared/llm.ts'

Deno.serve(async req => {
  const preflight = handlePreflight(req)
  if (preflight) return preflight
  if (!(await signedInUserId(req))) return json({ error: 'Log in to use the GD panel' }, 401)

  if (!Deno.env.get('GEMINI_API_KEY')) {
    return json({ ok: false, keyPresent: false, message: 'GEMINI_API_KEY secret is not set' }, 500)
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
  })
  const generateMs = Date.now() - generateStarted

  return json({ ok: test.ok, keyPresent: true, model: model ?? MODEL, models, test, modelsMs, generateMs })
})
