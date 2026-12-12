import { useCallback, useSyncExternalStore } from 'react'
import type { GdEngine } from './engine/GdEngine'
import type { GdSnapshot } from './engine/types'

const noop = () => {}

/** Re-render whenever the engine's snapshot changes. */
export function useGdSnapshot(engine: GdEngine | null): GdSnapshot | null {
  const subscribe = useCallback((listener: () => void) => (engine ? engine.subscribe(listener) : noop), [engine])
  const getSnapshot = useCallback(() => (engine ? engine.getSnapshot() : null), [engine])
  return useSyncExternalStore(subscribe, getSnapshot)
}
