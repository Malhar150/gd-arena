import { useCallback, useEffect, useState } from 'react'
import { fetchHistory, type GdHistoryItem } from '../gd/gdApi'

export type HistoryState =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'ready'; history: GdHistoryItem[] }

/** The signed-in user's GDs, newest first, with a way to try again if loading failed. */
export function useHistory() {
  const [state, setState] = useState<HistoryState>({ status: 'loading' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchHistory()
      .then(history => {
        if (!cancelled) setState({ status: 'ready', history })
      })
      .catch(() => {
        if (!cancelled) setState({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const retry = useCallback(() => {
    setState({ status: 'loading' })
    setAttempt(n => n + 1)
  }, [])

  return { state, retry }
}
