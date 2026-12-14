import { useCallback, useEffect, useState } from 'react'
import { gdsLeft, type GdAllowance } from './allowance'
import { fetchAllowance } from './gdApi'

export type AllowanceState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; allowance: GdAllowance }

/** How often the "unlocks in …" countdown updates while every GD is used. */
const TICK_MS = 30_000

/**
 * How many GDs the signed-in user can still start, and the current time to word it with.
 * While every GD is used, it keeps the countdown current and loads again once the next GD unlocks,
 * so the page doesn't need a refresh.
 */
export function useGdAllowance() {
  const [state, setState] = useState<AllowanceState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [now, setNow] = useState(() => new Date())

  useEffect(() => {
    let cancelled = false
    fetchAllowance()
      .then(allowance => {
        if (cancelled) return
        setState({ status: 'ready', allowance })
        setNow(new Date())
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const unlockAt = state.status === 'ready' && gdsLeft(state.allowance) === 0 ? state.allowance.nextUnlockAt : null
  useEffect(() => {
    if (!unlockAt) return
    const timer = setInterval(() => {
      const current = new Date()
      setNow(current)
      if (current >= unlockAt) setAttempt(n => n + 1)
    }, TICK_MS)
    return () => clearInterval(timer)
  }, [unlockAt])

  /** Loads the count again, for example after the database refused a new GD. */
  const reload = useCallback(() => setAttempt(n => n + 1), [])

  // Only a known "none left" blocks starting. While loading, or if the count failed, the database decides.
  const canStart = state.status !== 'ready' || gdsLeft(state.allowance) > 0

  return { state, now, reload, canStart }
}
