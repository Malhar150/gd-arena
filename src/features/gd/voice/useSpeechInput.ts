import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { SpeechInput, type SpeechInputEvents, type SpeechInputState } from './SpeechInput'
import { browserRecognition } from './browserRecognition'

const IDLE: SpeechInputState = { listening: false, problem: null, heardNothing: false }
const noSubscribe = () => () => {}
const idleState = () => IDLE

export interface SpeechInputControls extends SpeechInputState {
  /** This browser can turn speech into text. */
  supported: boolean
  /** Start listening. Call from a click. */
  start(): void
  /** Stop listening and keep what was heard. */
  stop(): void
}

/** The user's microphone, one turn at a time. `events` may change on every render. */
export function useSpeechInput(events: SpeechInputEvents): SpeechInputControls {
  const [input] = useState(() => {
    const backend = browserRecognition()
    return backend ? new SpeechInput(backend) : null
  })
  const state = useSyncExternalStore(input ? input.subscribe : noSubscribe, input ? input.getState : idleState)

  // Always deliver to the latest callbacks, which see the latest message box.
  useEffect(() => {
    input?.setEvents(events)
  })

  // Leaving the room turns the microphone off.
  useEffect(() => {
    if (!input) return
    return () => {
      input.setEvents(null)
      input.stop()
    }
  }, [input])

  const start = useCallback(() => input?.start(), [input])
  const stop = useCallback(() => input?.stop(), [input])
  return { ...state, supported: input !== null, start, stop }
}
