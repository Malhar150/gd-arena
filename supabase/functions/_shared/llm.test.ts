import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// llm.ts runs on Deno and reads its settings from Deno.env: give it just that, before importing it.
vi.stubGlobal('Deno', { env: { get: (name: string) => (name === 'GEMINI_API_KEY' ? 'test-key' : undefined) } })
const { generate } = await import('./llm.ts')

const options = { system: 'system', prompt: 'prompt', maxOutputTokens: 100, timeoutMs: 100 }

/** A fetch that never answers until its time limit aborts it, like an overloaded Gemini. */
function hangingFetch(_url: string, init: RequestInit): Promise<Response> {
  return new Promise((_resolve, reject) => init.signal?.addEventListener('abort', () => reject(init.signal?.reason)))
}

function geminiReply(text: string): Response {
  return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 })
}

// Each test replaces fetch with a fake Gemini; the real API is never called.
beforeEach(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {})
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('generate', () => {
  it('returns the reply when Gemini answers in time', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => geminiReply('Hello')))
    const result = await generate(options)
    expect(result).toEqual({ ok: true, text: 'Hello', usage: { inputTokens: undefined, outputTokens: undefined, thinkingTokens: undefined } })
  })

  it('gives up on a request that hangs and reports a rate limit, so the room retries', async () => {
    vi.stubGlobal('fetch', vi.fn(hangingFetch))
    const started = Date.now()
    const result = await generate(options)
    expect(result).toMatchObject({ ok: false, kind: 'rate_limited', message: 'The model took too long to answer.' })
    expect(Date.now() - started).toBeLessThan(1_000)
  })

  it('also gives up when the headers arrive but the reply stalls', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (_url: string, init: RequestInit) => {
        const body = new ReadableStream({
          start(controller) {
            init.signal?.addEventListener('abort', () => controller.error(init.signal?.reason))
          },
        })
        return new Response(body, { status: 200 })
      }),
    )
    const result = await generate(options)
    expect(result).toMatchObject({ ok: false, kind: 'rate_limited' })
  })

  it('does not wait out a retry that would end after the time limit', async () => {
    const fetch = vi.fn(async () => new Response('{"error": {"details": [{"retryDelay": "1s"}]}}', { status: 503 }))
    vi.stubGlobal('fetch', fetch)
    const started = Date.now()
    const result = await generate(options)
    expect(result).toMatchObject({ ok: false, kind: 'rate_limited', retryAfterMs: 1_000 })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(Date.now() - started).toBeLessThan(500)
  })

  it('retries a short rate limit within the time limit', async () => {
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response('{"retryDelay": "0.01s"}', { status: 429 }))
      .mockResolvedValueOnce(geminiReply('Second try'))
    vi.stubGlobal('fetch', fetch)
    const result = await generate({ ...options, timeoutMs: 2_000 })
    expect(result).toMatchObject({ ok: true, text: 'Second try' })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('reports a lost connection as an error, not a rate limit', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('connection reset'))))
    const result = await generate(options)
    expect(result).toEqual({ ok: false, kind: 'error', status: 502, message: 'Could not reach Gemini: connection reset' })
  })
})
