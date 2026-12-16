// Reads the panel's lines aloud with the browser's built-in speech (speechSynthesis, part of the
// Web Speech API). Nothing to install and no API key: the voices come with the browser.
//
// Plain TypeScript, like GdEngine. The room drives it through usePanelVoice, and tests drive it
// with a fake SpeechBackend. It tells the engine when a line starts and stops being read aloud,
// so the next panellist waits for it.

import { CHARACTERS, PANEL } from '../characters'
import type { AiSpeaker } from '../contract'
import { assignVoices, estimateSpeechMs, splitForSpeech, type VoiceInfo } from './voices'

/** One piece of speech to play. */
export interface SpeechRequest {
  text: string
  voice: VoiceInfo | null
  lang: string
  pitch: number
  rate: number
  onStart(): void
  onEnd(): void
  onError(error: string): void
}

/** What PanelVoice needs from the browser. browserSpeech() in browserSpeech.ts is the real one. */
export interface SpeechBackend {
  getVoices(): readonly VoiceInfo[]
  /** Browsers load their voices late: call `listener` when the list changes. Returns a function that stops it. */
  onVoicesChanged(listener: () => void): () => void
  speak(request: SpeechRequest): void
  /** Stop and forget everything playing or queued. */
  cancel(): void
  /** False until the user has clicked or typed on the page: browsers refuse to play sound before that. */
  hasUserActivation(): boolean
  /** Play nothing, from inside a click, so browsers that insist on a click (Safari) allow speech. */
  prime(): void
}

/**
 * blocked:     the browser wants a click before it plays speech.
 * unavailable: speech doesn't work in this browser (no voices, or it never starts).
 */
export type VoiceProblem = 'blocked' | 'unavailable'

export interface PanelVoiceState {
  /** Who is being read aloud right now, and which line. */
  speaker: AiSpeaker | null
  lineId: string | null
  problem: VoiceProblem | null
}

/** A line that hasn't started playing after this long is treated as failed. */
export const START_TIMEOUT_MS = 6_000
/** After this many failed lines in a row, stop trying until the user turns voices on again. */
const FAILURES_BEFORE_GIVING_UP = 2

export class PanelVoice {
  private readonly backend: SpeechBackend
  private state: PanelVoiceState = { speaker: null, lineId: null, problem: null }
  private readonly listeners = new Set<() => void>()
  private voices: Partial<Record<AiSpeaker, VoiceInfo>> = {}
  private onSpeakingChange: ((speaking: boolean) => void) | null = null
  private stopWatchingVoices: (() => void) | null = null

  /** Bumped for every new line and every stop, so late events from an older line are ignored. */
  private lineSeq = 0
  private timer: ReturnType<typeof setTimeout> | null = null
  private failures = 0
  private everStarted = false
  private userUnlocked = false
  /** The browser refused outright: only a click on "Turn on" (unlock) tries again. */
  private needsUnlock = false

  constructor(backend: SpeechBackend) {
    this.backend = backend
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getState = (): PanelVoiceState => this.state

  /** Start using the voice. `onSpeakingChange` hears when a line starts and stops being read aloud. */
  attach(onSpeakingChange: (speaking: boolean) => void): void {
    this.onSpeakingChange = onSpeakingChange
    this.pickVoices()
    this.stopWatchingVoices ??= this.backend.onVoicesChanged(() => this.pickVoices())
  }

  /** Go quiet and let go of the browser. Nobody is told, because the room is going away. */
  detach(): void {
    this.onSpeakingChange = null
    this.stop()
    this.stopWatchingVoices?.()
    this.stopWatchingVoices = null
  }

  /** Read a line aloud, cutting off whatever was playing. */
  speak(speaker: AiSpeaker, text: string, lineId: string | null = null): void {
    const seq = ++this.lineSeq
    this.clearTimer()
    this.backend.cancel()

    // Blocked only because nobody had clicked yet: any click or key press since then is enough.
    if (this.state.problem === 'blocked' && !this.needsUnlock && this.backend.hasUserActivation()) this.update({ problem: null })
    const pieces = splitForSpeech(text)
    if (pieces.length === 0 || this.state.problem) return this.quiet()
    if (!this.backend.hasUserActivation()) {
      this.update({ problem: 'blocked' })
      return this.quiet()
    }

    const profile = CHARACTERS[speaker].voiceProfile
    const voice = this.voices[speaker] ?? null
    let started = false
    this.update({ speaker, lineId })
    this.onSpeakingChange?.(true)
    this.startTimer(START_TIMEOUT_MS, () => this.fail(seq, 'did-not-start'))

    const playPiece = (index: number) => {
      this.backend.speak({
        text: pieces[index],
        voice,
        lang: voice?.lang ?? profile.lang,
        pitch: profile.pitch,
        rate: profile.rate,
        onStart: () => {
          if (seq !== this.lineSeq || started) return
          started = true
          this.everStarted = true
          this.failures = 0
          // It is playing: allow (generously) for the whole line, in case its end is never reported.
          this.startTimer(estimateSpeechMs(text, profile.rate) * 1.6 + 5_000, () => this.stopLine(seq))
        },
        onEnd: () => {
          if (seq !== this.lineSeq) return
          if (index + 1 < pieces.length) playPiece(index + 1)
          else this.endLine(seq)
        },
        onError: error => this.fail(seq, error),
      })
    }
    playPiece(0)
  }

  /** Cut off whatever is playing. */
  stop(): void {
    this.stopLine(this.lineSeq)
  }

  /** Call from a click or tap: lets a browser that blocked speech play it, and tries again after failures. */
  unlock(): void {
    this.failures = 0
    this.userUnlocked = true
    this.needsUnlock = false
    this.backend.prime()
    if (this.state.problem) this.update({ problem: null })
  }

  // ---- Internals -----------------------------------------------------------------------------

  private pickVoices(): void {
    this.voices = assignVoices(this.backend.getVoices(), PANEL)
  }

  /** The line finished on its own. */
  private endLine(seq: number): void {
    if (seq !== this.lineSeq) return
    this.lineSeq++
    this.clearTimer()
    this.quiet()
  }

  /** Cut the line off. */
  private stopLine(seq: number): void {
    if (seq !== this.lineSeq) return
    this.lineSeq++
    this.clearTimer()
    this.backend.cancel()
    this.quiet()
  }

  private fail(seq: number, error: string): void {
    if (seq !== this.lineSeq) return
    // Something else (another tab, the system) took over the speech: not this browser's fault.
    if (error !== 'interrupted' && error !== 'canceled') {
      this.failures++
      if (error === 'not-allowed' || this.failures >= FAILURES_BEFORE_GIVING_UP) {
        this.needsUnlock = true
        // Refused, or never played and nobody has clicked "Turn on" yet: a click may be all it needs.
        const tryClick = error === 'not-allowed' || !(this.everStarted || this.userUnlocked)
        this.update({ problem: tryClick ? 'blocked' : 'unavailable' })
      }
    }
    this.stopLine(seq)
  }

  /** Nobody is speaking now: tell the room and the engine (once). */
  private quiet(): void {
    if (this.state.speaker === null) return
    this.update({ speaker: null, lineId: null })
    this.onSpeakingChange?.(false)
  }

  private startTimer(ms: number, run: () => void): void {
    this.clearTimer()
    this.timer = setTimeout(run, ms)
  }

  private clearTimer(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private update(patch: Partial<PanelVoiceState>): void {
    this.state = { ...this.state, ...patch }
    for (const listener of this.listeners) listener()
  }
}
