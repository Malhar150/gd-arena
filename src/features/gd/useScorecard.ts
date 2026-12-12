import { useCallback, useEffect, useState } from 'react'
import { fetchScorecard, requestScorecard } from './gdApi'
import type { Scorecard } from './scorecard'

export type ScorecardState =
  /** Checking whether this GD already has a saved scorecard. */
  | { status: 'loading' }
  /** The judge is working. retryInSeconds is set while waiting out a Gemini rate limit. */
  | { status: 'judging'; retryInSeconds: number | null }
  | { status: 'ready'; scorecard: Scorecard }
  | { status: 'failed'; message: string }

/** How many rate-limited answers to sit through before asking the user to try later. */
const MAX_RATE_LIMITED_TRIES = 4

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Loads a finished GD's scorecard, asking the judge to create it the first time.
 * Pass enabled = false until the session is known to have ended.
 */
export function useScorecard(sessionId: string, enabled: boolean) {
  const [state, setState] = useState<ScorecardState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let cancelled = false

    async function load() {
      try {
        const saved = await fetchScorecard(sessionId)
        if (cancelled) return
        if (saved) {
          setState({ status: 'ready', scorecard: saved })
          return
        }

        setState({ status: 'judging', retryInSeconds: null })
        for (let tries = 1; tries <= MAX_RATE_LIMITED_TRIES; tries++) {
          const response = await requestScorecard(sessionId)
          if (cancelled) return
          if (response.status === 'ok') {
            setState({ status: 'ready', scorecard: response.scorecard })
            return
          }
          const waitMs = Math.min(30_000, Math.max(3_000, response.retryAfterMs))
          setState({ status: 'judging', retryInSeconds: Math.ceil(waitMs / 1000) })
          await sleep(waitMs)
          if (cancelled) return
          setState({ status: 'judging', retryInSeconds: null })
        }
        setState({
          status: 'failed',
          message: 'The free AI quota is busy right now, so your GD could not be scored yet. Try again in a minute.',
        })
      } catch (error) {
        if (!cancelled) setState({ status: 'failed', message: error instanceof Error ? error.message : 'Could not score this GD.' })
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [sessionId, enabled, attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt(n => n + 1)
  }, [])

  return { state, retry }
}
