// Turns the user's voice into text with the browser's speech recognition (SpeechRecognition, part of
// the Web Speech API; Chrome, Edge and Safari have it). One turn at a time: the mic is on only while
// the user holds the floor, so it never hears the panel's voices.
//
// Plain TypeScript: the message box drives it through useSpeechInput, and tests drive it with a fake
// RecognitionBackend.

import { joinResults, joinText, type RecognitionPiece } from './speechText'

/** One run of the browser's recogniser. */
export interface RecognitionSession {
  start(): void
  /** Stop and throw away anything not yet recognised. */
  abort(): void
}

export interface RecognitionHandlers {
  /** Every result of this run so far, each time something new is heard. */
  onResult(pieces: RecognitionPiece[]): void
  onError(error: string): void
  /** The run is over, whoever ended it. */
  onEnd(): void
}

/** What SpeechInput needs from the browser. browserRecognition() is the real one. */
export interface RecognitionBackend {
  create(lang: string, handlers: RecognitionHandlers): RecognitionSession
}

export interface SpeechInputEvents {
  /** What has been heard in this turn so far, as it changes. */
  onText(text: string): void
  /** The user paused after speaking: their turn is complete. Carries everything heard. */
  onDone(text: string): void
  onListeningChange(listening: boolean): void
}

/**
 * denied:      the user (or the browser) said no to the microphone.
 * no-mic:      there is no microphone.
 * network:     the speech service couldn't be reached.
 * unavailable: anything else: speech-to-text doesn't work here.
 */
export type MicProblem = 'denied' | 'no-mic' | 'network' | 'unavailable'

export interface SpeechInputState {
  listening: boolean
  problem: MicProblem | null
  /** The last turn ended without hearing a word. */
  heardNothing: boolean
}

/** After the user stops talking for this long, what they said is sent. */
export const PAUSE_TO_SEND_MS = 2_000
/** The browser ends a run by itself now and then (long turns, network hiccups); start a new one this many times. */
const MAX_RESTARTS = 3
const LANG = 'en-IN'
const FALLBACK_LANG = 'en-US'

export class SpeechInput {
  private readonly backend: RecognitionBackend
  private events: SpeechInputEvents | null = null
  private state: SpeechInputState = { listening: false, problem: null, heardNothing: false }
  private readonly listeners = new Set<() => void>()

  private session: RecognitionSession | null = null
  /** Bumped for every run, so events from a run that has been stopped are ignored. */
  private runSeq = 0
  private lang = LANG
  private restarts = 0
  /** Text from earlier runs in this turn, and the text heard so far in total. */
  private committed = ''
  private heard = ''
  private pauseTimer: ReturnType<typeof setTimeout> | null = null

  constructor(backend: RecognitionBackend) {
    this.backend = backend
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getState = (): SpeechInputState => this.state

  /** Where results go. The message box sets this once and keeps it up to date. */
  setEvents(events: SpeechInputEvents | null): void {
    this.events = events
  }

  /** Start listening for one turn. Call from a click: browsers ask for the microphone then. */
  start(): void {
    if (this.state.listening) return
    this.committed = ''
    this.heard = ''
    this.restarts = 0
    this.update({ listening: true, problem: null, heardNothing: false })
    this.events?.onListeningChange(true)
    this.run()
  }

  /** Stop listening and keep what was heard (it stays in the message box to edit or send). */
  stop(): void {
    this.end()
  }

  // ---- Internals -----------------------------------------------------------------------------

  private run(): void {
    const seq = ++this.runSeq
    const current = () => seq === this.runSeq && this.state.listening
    try {
      this.session = this.backend.create(this.lang, {
        onResult: pieces => {
          if (!current()) return
          const { final, interim } = joinResults(pieces)
          this.heard = joinText(this.committed, final, interim)
          this.events?.onText(this.heard)
          // Every new result means they are still talking: the pause starts again.
          if (this.heard) this.startPauseTimer()
        },
        onError: error => {
          if (current()) this.onError(error)
        },
        onEnd: () => {
          if (current()) this.onUnexpectedEnd()
        },
      })
      this.session.start()
    } catch (error) {
      console.warn('Speech recognition could not start', error)
      this.update({ problem: 'unavailable' })
      this.end()
    }
  }

  private onError(error: string): void {
    switch (error) {
      case 'aborted':
        return
      case 'no-speech':
        // Nothing heard for several seconds.
        return this.heard ? this.finishTurn() : this.end({ heardNothing: true })
      case 'language-not-supported':
        if (this.lang !== FALLBACK_LANG) {
          this.lang = FALLBACK_LANG
          this.session?.abort()
          return this.run()
        }
        return this.end({ problem: 'unavailable' })
      case 'not-allowed':
      case 'service-not-allowed':
        return this.end({ problem: 'denied' })
      case 'audio-capture':
        return this.end({ problem: 'no-mic' })
      case 'network':
        return this.end({ problem: 'network' })
      default:
        console.warn('Speech recognition error', error)
        return this.end({ problem: 'unavailable' })
    }
  }

  /** The browser ended the run while the user still had the floor: carry on in a new run. */
  private onUnexpectedEnd(): void {
    if (this.restarts >= MAX_RESTARTS) return this.heard ? this.finishTurn() : this.end({ heardNothing: true })
    this.restarts++
    this.committed = this.heard
    this.run()
  }

  /** The user has finished speaking: hand over what they said. */
  private finishTurn(): void {
    const text = this.heard
    this.end()
    if (text) this.events?.onDone(text)
  }

  private end(patch: Partial<SpeechInputState> = {}): void {
    this.runSeq++
    this.clearPauseTimer()
    this.session?.abort()
    this.session = null
    const wasListening = this.state.listening
    this.update({ ...patch, listening: false })
    if (wasListening) this.events?.onListeningChange(false)
  }

  private startPauseTimer(): void {
    this.clearPauseTimer()
    this.pauseTimer = setTimeout(() => this.finishTurn(), PAUSE_TO_SEND_MS)
  }

  private clearPauseTimer(): void {
    if (this.pauseTimer) clearTimeout(this.pauseTimer)
    this.pauseTimer = null
  }

  private update(patch: Partial<SpeechInputState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }
}
