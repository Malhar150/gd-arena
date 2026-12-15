// The only file that talks to an LLM provider.
//
// Every Edge Function calls generate() from here, so switching from Gemini to
// another provider (for example the Claude API) means rewriting this one file.
// The API key is read from the GEMINI_API_KEY secret and never leaves the server.

export interface GenerateOptions {
  /** Instructions that set up the model's role and rules. */
  system: string
  /** The request itself (transcript, task, ...). */
  prompt: string
  /** Hard cap on the reply length, to keep usage small. */
  maxOutputTokens: number
  temperature?: number
  /** Ask the model to reply with JSON only. */
  json?: boolean
  /** Optional JSON Schema the reply must follow (needs json: true). */
  jsonSchema?: Record<string, unknown>
  /** How much the model may "think" before answering. Less thinking = faster replies. */
  thinkingLevel?: 'minimal' | 'low' | 'medium' | 'high'
  /** Use a different model for this call only (default: MODEL). */
  model?: string
  /** Give up after this long, retries included (default: DEFAULT_TIMEOUT_MS). */
  timeoutMs?: number
}

export interface Usage {
  inputTokens?: number
  outputTokens?: number
  thinkingTokens?: number
}

export type GenerateResult =
  | { ok: true; text: string; usage: Usage }
  // Gemini is rate limiting us, is overloaded, or did not answer in time: try again shortly.
  | { ok: false; kind: 'rate_limited'; retryAfterMs: number; message: string }
  | { ok: false; kind: 'error'; status: number; message: string }

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta'

/**
 * Model id. Flash-Lite answers in about half a second on the free tier, where the bigger Flash
 * models took 13-85 seconds for the same tiny request: far too slow for a live discussion.
 * Override without a code change by setting the GEMINI_MODEL secret.
 */
export const MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-3.5-flash-lite'

/** Retries for a rate-limited call within one request, and the longest single wait we accept. */
const MAX_RETRIES = 2
const MAX_WAIT_MS = 8_000

/**
 * How long one generate() call may take, retries included. Flash-Lite normally answers in 1-3 seconds,
 * but an overloaded Gemini once kept a request open for 108 seconds. Past this limit the call reports
 * rate_limited, so the GD room shows "The panel is thinking…" and asks again a few seconds later.
 */
const DEFAULT_TIMEOUT_MS = 20_000
const RETRY_AFTER_TIMEOUT_MS = 3_000

function apiKey(): string {
  const key = Deno.env.get('GEMINI_API_KEY')
  if (!key) throw new Error('GEMINI_API_KEY secret is not set')
  return key
}

export async function generate(opts: GenerateOptions): Promise<GenerateResult> {
  const body = {
    systemInstruction: { parts: [{ text: opts.system }] },
    contents: [{ role: 'user', parts: [{ text: opts.prompt }] }],
    generationConfig: {
      maxOutputTokens: opts.maxOutputTokens,
      temperature: opts.temperature ?? 0.9,
      ...(opts.json ? { responseMimeType: 'application/json' } : {}),
      ...(opts.json && opts.jsonSchema ? { responseJsonSchema: opts.jsonSchema } : {}),
      ...(opts.thinkingLevel ? { thinkingConfig: { thinkingLevel: opts.thinkingLevel } } : {}),
    },
  }

  const key = apiKey()
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS
  const deadline = Date.now() + timeoutMs

  for (let attempt = 0; ; attempt++) {
    // The time limit covers reading the reply too: Gemini can send the headers and then stall.
    const signal = AbortSignal.timeout(Math.max(0, deadline - Date.now()))
    let res: Response
    let raw: string
    try {
      res = await fetch(`${API_BASE}/models/${opts.model ?? MODEL}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(body),
        signal,
      })
      raw = await res.text()
    } catch (error) {
      if (signal.aborted) {
        console.warn(`Gemini did not answer within ${timeoutMs} ms (attempt ${attempt + 1})`)
        return { ok: false, kind: 'rate_limited', retryAfterMs: RETRY_AFTER_TIMEOUT_MS, message: 'The model took too long to answer.' }
      }
      const reason = error instanceof Error ? error.message : String(error)
      return { ok: false, kind: 'error', status: 502, message: `Could not reach Gemini: ${reason}` }
    }

    if (res.ok) {
      const data = JSON.parse(raw)
      const candidate = data?.candidates?.[0]
      const parts: { text?: string; thought?: boolean }[] = candidate?.content?.parts ?? []
      const text = parts
        .filter(part => !part.thought)
        .map(part => part.text ?? '')
        .join('')
        .trim()
      const usage: Usage = {
        inputTokens: data?.usageMetadata?.promptTokenCount,
        outputTokens: data?.usageMetadata?.candidatesTokenCount,
        thinkingTokens: data?.usageMetadata?.thoughtsTokenCount,
      }
      if (!text) {
        return { ok: false, kind: 'error', status: 502, message: `Empty reply (finishReason: ${candidate?.finishReason ?? 'unknown'})` }
      }
      return { ok: true, text, usage }
    }

    const isRateLimit = res.status === 429 || res.status === 503
    if (!isRateLimit) {
      return { ok: false, kind: 'error', status: res.status, message: raw.slice(0, 500) }
    }

    const waitMs = retryDelayMs(res, raw, attempt)
    console.warn(`Gemini HTTP ${res.status} on attempt ${attempt + 1}, suggested wait ${waitMs} ms`)
    const outOfTime = Date.now() + waitMs >= deadline
    if (attempt >= MAX_RETRIES || waitMs > MAX_WAIT_MS || outOfTime) {
      return { ok: false, kind: 'rate_limited', retryAfterMs: waitMs, message: 'The model is rate limited right now.' }
    }
    await new Promise(resolve => setTimeout(resolve, waitMs))
  }
}

/** Gemini says how long to wait ("retryDelay": "17s"); if it doesn't, back off exponentially with jitter. */
function retryDelayMs(res: Response, errorText: string, attempt: number): number {
  const header = Number(res.headers.get('retry-after'))
  if (header > 0) return header * 1000
  const match = errorText.match(/"retryDelay":\s*"(\d+(?:\.\d+)?)s"/)
  if (match) return Math.ceil(Number(match[1]) * 1000)
  return 1000 * 2 ** attempt + Math.floor(Math.random() * 500)
}

/** Names of the Gemini models this key can generate text with (used by the health check). */
export async function listModels(): Promise<string[]> {
  const res = await fetch(`${API_BASE}/models?pageSize=200`, {
    headers: { 'x-goog-api-key': apiKey() },
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
  })
  if (!res.ok) throw new Error(`listModels failed with HTTP ${res.status}`)
  const data = await res.json()
  return (data?.models ?? [])
    .filter((m: { supportedGenerationMethods?: string[] }) => m.supportedGenerationMethods?.includes('generateContent'))
    .map((m: { name: string }) => m.name.replace(/^models\//, ''))
    .filter((name: string) => name.startsWith('gemini'))
}
