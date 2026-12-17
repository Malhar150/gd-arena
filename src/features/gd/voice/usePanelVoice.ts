import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import type { AiSpeaker } from '../contract'
import type { GdEngine } from '../engine/GdEngine'
import type { GdSnapshot } from '../engine/types'
import { PanelVoice, type PanelVoiceState, type VoiceProblem } from './PanelVoice'
import { browserSpeech } from './browserSpeech'

/** Remembered on this device, so muting once keeps the panel quiet next time too. */
const STORAGE_KEY = 'gd-arena.voices'

function voicesWanted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off'
  } catch {
    return true
  }
}

const SILENT: PanelVoiceState = { speaker: null, lineId: null, problem: null }
const noSubscribe = () => () => {}
const silentState = () => SILENT

export interface PanelVoiceControls {
  /** This browser can read text aloud at all. */
  supported: boolean
  enabled: boolean
  /** Call from a click, so the browser allows sound. */
  setEnabled(on: boolean): void
  /** Who is being read aloud, and which message. */
  speaker: AiSpeaker | null
  speakingMessageId: string | null
  problem: VoiceProblem | null
  /** Call from a click: lets a browser that blocked speech play it. */
  unlock(): void
  /** Cut off whoever is speaking (the user has taken the floor). */
  silence(): void
}

/**
 * Reads each new panel line aloud and tells the engine while it does, so the next panellist waits.
 * Stops when the user sends a message (they have the floor), when the GD is closing, or when muted.
 */
export function usePanelVoice(engine: GdEngine | null, snapshot: GdSnapshot | null): PanelVoiceControls {
  const [voice] = useState(() => {
    const backend = browserSpeech()
    return backend ? new PanelVoice(backend) : null
  })
  const [enabled, setEnabledState] = useState(voicesWanted)
  const state = useSyncExternalStore(voice ? voice.subscribe : noSubscribe, voice ? voice.getState : silentState)

  // 1. Tell the engine whenever a line starts or stops being read aloud.
  useEffect(() => {
    if (!voice || !engine) return
    voice.attach(speaking => engine.setPanelSpeaking(speaking))
    return () => voice.detach()
  }, [voice, engine])

  // 2. Read each new panel line. Lines said before this page opened (after a reload) stay quiet.
  const messages = snapshot?.messages
  const handled = useRef<number | null>(null)
  useEffect(() => {
    if (!voice || !messages) return
    const from = handled.current ?? messages.length
    handled.current = messages.length
    const latest = messages.slice(from).at(-1)
    if (!latest) return
    if (latest.speaker === 'user') voice.stop()
    else if (enabled) voice.speak(latest.speaker, latest.content, latest.id)
  }, [voice, messages, enabled])

  // 3. "End GD" or muting cuts the current speaker off. The closing line is still read.
  const closing = snapshot?.phase === 'ending'
  useEffect(() => {
    if (closing || !enabled) voice?.stop()
  }, [voice, closing, enabled])

  const setEnabled = useCallback(
    (on: boolean) => {
      setEnabledState(on)
      try {
        localStorage.setItem(STORAGE_KEY, on ? 'on' : 'off')
      } catch {
        // Private browsing can refuse storage: the choice just isn't remembered.
      }
      if (on) voice?.unlock()
    },
    [voice],
  )
  const unlock = useCallback(() => voice?.unlock(), [voice])
  const silence = useCallback(() => voice?.stop(), [voice])

  const on = enabled && voice !== null
  return {
    supported: voice !== null,
    enabled: on,
    setEnabled,
    speaker: on ? state.speaker : null,
    speakingMessageId: on ? state.lineId : null,
    problem: on ? state.problem : null,
    unlock,
    silence,
  }
}
