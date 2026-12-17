import { useEffect, useState } from 'react'
import { fetchPreviousTry, type GdHistoryItem, type GdSession } from './gdApi'

/**
 * Your last scored GD on the same topic before this one, for the "Since your last try" comparison.
 * null while loading, when there is none, or if it can't be loaded: the comparison is a bonus, so a
 * failure only hides it. Pass enabled = false until the GD is known to have ended.
 */
export function usePreviousTry(gd: GdSession | null, enabled: boolean): GdHistoryItem | null {
  const [previous, setPrevious] = useState<{ forId: string; item: GdHistoryItem | null } | null>(null)
  const id = gd?.id
  const topic = gd?.topic
  const startedAt = gd?.startedAt

  useEffect(() => {
    if (!enabled || !id || !topic || !startedAt) return
    let cancelled = false
    fetchPreviousTry({ id, topic, startedAt })
      .then(item => {
        if (!cancelled) setPrevious({ forId: id, item })
      })
      .catch(error => {
        console.warn('Could not load the previous try', error)
      })
    return () => {
      cancelled = true
    }
  }, [enabled, id, topic, startedAt])

  // A result for another GD (the page moved on) is never shown.
  return previous && previous.forId === id ? previous.item : null
}
