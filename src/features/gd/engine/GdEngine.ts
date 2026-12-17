// The live GD engine: decides when the panel speaks, asks the director for lines, plays them
// one by one with a typing indicator, and runs the end-of-GD flow.
//
// It is plain TypeScript with no React in it. The room page subscribes to snapshots, and the
// only ways in are sendUserMessage(), setUserTyping(), setUserSpeaking(), setAway(), setPanelSpeaking()
// and endNow(). Voices sit outside the engine: the room reads each new line aloud and calls
// setPanelSpeaking() so the next line waits for it, and the user's recognised speech arrives through
// sendUserMessage() like typed text.
//
// A tick runs every 250 ms and moves things forward. Keeping all timing in one place, driven by
// an injectable clock, makes the flow easy to follow and to test.

import {
  CUT_IN_AFTER_TYPING_SECONDS,
  FIRST_INVITE_AFTER_SILENT_TURNS,
  LIMITS,
  REPEAT_INVITE_AFTER_SILENT_TURNS,
  type AiSpeaker,
  type DirectorReason,
  type DirectorRequest,
  type DirectorResponse,
  type Speaker,
  type TimeCheck,
} from '../contract'
import {
  CONCLUSION_TYPING_GRACE_MS,
  CONCLUSION_WINDOW_MS,
  MAX_SPEAKING_MS,
  MIN_DIRECTOR_GAP_MS,
  MIN_TYPING_MS,
  PACE,
  PANEL_CONCLUSIONS_TIMEOUT_MS,
  SCRIPT,
  USER_REPLY_DEBOUNCE_MS,
  WRAP_UP_AT_SECONDS,
  spokenGapMs,
  staggerMs,
} from './pacing'
import type { ChatMessage, EndReason, GdEngineDeps, GdSettings, GdSnapshot, MessageFlags } from './types'

/** A line waiting to be spoken. */
interface QueuedLine {
  speaker: AiSpeaker
  message: string
  flags: MessageFlags
}

/** The line currently being "typed", and when it will appear. */
interface TypingLine extends QueuedLine {
  showAt: number
}

const TICK_MS = 250

export class GdEngine {
  private readonly settings: GdSettings
  private readonly deps: GdEngineDeps
  private readonly now: () => number
  private readonly random: () => number

  private snapshot: GdSnapshot
  private readonly listeners = new Set<() => void>()
  private timer: ReturnType<typeof setInterval> | null = null

  // Lines from the director that have not been shown yet.
  private queue: QueuedLine[] = []
  private typing: TypingLine | null = null
  private lastMessageAt = 0

  // Voices: when the current panel line started being read aloud (null when nobody is speaking),
  // and whether the newest line was read aloud, so the next speaker can come in quickly.
  private speakingSince: number | null = null
  private lastLineSpoken = false

  // Director requests. Bumping requestSeq makes any answer still on its way stale.
  private requestSeq = 0
  private inFlight = false
  private lastCallAt = -Infinity
  private nextCallAt = 0
  private pendingReason: DirectorReason | null = null
  private failures = 0

  // Waiting for the user (after the opening or an invite), and the Easy-mode polite hold.
  private holdUntil = 0
  private typingSince: number | null = null
  /** The user's microphone is on: the panel holds back except for a cut-in. */
  private userSpeaking = false
  private cutInDecided = false

  // Inviting a silent user.
  private userSilentTurns = 0
  private silentSinceInvite = 0
  private invitesSinceUserSpoke = 0

  // One-off time checks.
  private halfwayDone = false
  private wrapUpDone = false

  // End of GD.
  private conclusionsStartedAt = 0
  private conclusionsRequested = false
  private conclusionsDone = false
  private conclusionDeadline: number | null = null
  private finishing = false
  /** When the user switched away from the tab, or null while they are here. */
  private awaySince: number | null = null
  private saveChain: Promise<void> = Promise.resolve()

  constructor(settings: GdSettings, initialMessages: readonly ChatMessage[], deps: GdEngineDeps) {
    this.settings = settings
    this.deps = deps
    this.now = deps.now ?? Date.now
    this.random = deps.random ?? Math.random

    const now = this.now()
    const lastUserIndex = initialMessages.findLastIndex(m => m.speaker === 'user')
    this.userSilentTurns = initialMessages.length - 1 - lastUserIndex
    this.silentSinceInvite = this.userSilentTurns
    this.lastMessageAt = now
    if (initialMessages.at(-1)?.speaker === 'user') this.pendingReason = 'user_spoke'

    // When resuming after a reload, don't repeat time checks that already happened.
    const secondsLeft = this.secondsLeftAt(now)
    this.halfwayDone = secondsLeft <= settings.durationMinutes * 30
    this.wrapUpDone = secondsLeft <= WRAP_UP_AT_SECONDS[settings.durationMinutes]

    // A fresh GD starts with the moderator's opening line.
    if (initialMessages.length === 0) this.queue.push(this.scripted(SCRIPT.opening(settings.topic, settings.durationMinutes)))

    this.snapshot = {
      phase: 'discussion',
      messages: initialMessages,
      typingSpeaker: null,
      panelThinking: false,
      connectionProblem: false,
      saveProblem: false,
      secondsLeft,
      conclusionSecondsLeft: null,
      endReason: null,
    }
  }

  // ---- Public API -------------------------------------------------------------------------

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener)
    return () => this.listeners.delete(listener)
  }

  getSnapshot = (): GdSnapshot => this.snapshot

  /** Start (or resume) the clock. Safe to call again after stop(). */
  start(): void {
    if (this.timer || this.snapshot.phase === 'ended') return
    this.timer = setInterval(() => this.tick(), TICK_MS)
    this.tick()
  }

  /** Pause everything; any director answer still on its way is ignored. */
  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
    this.requestSeq++
    this.inFlight = false
  }

  /**
   * The single entry point for everything the user says, typed or spoken. Returns false if the message
   * was not accepted: empty, before the moderator has opened, or once the GD is closing.
   */
  sendUserMessage(text: string, options: { spoken?: boolean } = {}): boolean {
    const content = text.trim().slice(0, LIMITS.lineLength)
    const phase = this.snapshot.phase
    if (!content || this.snapshot.messages.length === 0 || phase === 'ending' || phase === 'ended') return false

    const now = this.now()
    const isConclusion = phase === 'conclusions' || phase === 'user_conclusion'
    this.dropPendingLines()
    this.typingSince = null
    this.userSilentTurns = 0
    this.silentSinceInvite = 0
    this.invitesSinceUserSpoke = 0
    this.holdUntil = 0
    const flags: MessageFlags = {
      source: 'user',
      ...(isConclusion ? { isConclusion: true } : {}),
      ...(options.spoken ? { spoken: true } : {}),
    }
    this.publish({ speaker: 'user', content, flags })

    if (isConclusion) {
      this.close('time_up', SCRIPT.closing())
    } else {
      this.pendingReason = 'user_spoke'
      this.nextCallAt = Math.max(this.lastCallAt + MIN_DIRECTOR_GAP_MS, now + USER_REPLY_DEBOUNCE_MS)
    }
    return true
  }

  /** Call whenever the user's draft changes: true while there is unsent text in the box. */
  setUserTyping(isTyping: boolean): void {
    if (!isTyping) {
      this.typingSince = null
      return
    }
    if (this.typingSince !== null) return
    const now = this.now()
    this.typingSince = now
    this.cutInDecided = false
    const pace = PACE[this.settings.difficulty]
    if (pace.politeHoldMs > 0) this.holdUntil = Math.max(this.holdUntil, now + pace.politeHoldMs)
    else if (now < this.holdUntil) this.holdUntil = now + CUT_IN_AFTER_TYPING_SECONDS * 1000
  }

  /**
   * Voice input: true while the user's microphone is on. The panel holds back while you speak, as people
   * do in a real GD; on Medium and Hard someone may still cut in once you have gone on for a while (the
   * same rule as for typing). Speaking counts as typing; once the mic is off, setUserTyping() says
   * whether there is still unsent text.
   */
  setUserSpeaking(speaking: boolean): void {
    this.userSpeaking = speaking
    if (speaking) this.setUserTyping(true)
  }

  /**
   * Call when the user leaves the tab (true) and comes back (false). The panel waits while nobody is
   * watching instead of talking to an empty room, and spends no Gemini calls. The GD clock keeps
   * running, as in a real GD. Browsers slow down timers in background tabs to about once a minute,
   * so without this a GD left in the background crawls on for many minutes.
   */
  setAway(away: boolean): void {
    const now = this.now()
    if (away) {
      this.awaySince ??= now
      return
    }
    if (this.awaySince === null) return
    // Every wait that was running picks up where it left off, so nothing fires the moment you return.
    const awayFor = now - this.awaySince
    this.awaySince = null
    this.holdUntil += awayFor
    this.nextCallAt += awayFor
    this.lastMessageAt += awayFor
    this.conclusionsStartedAt += awayFor
    if (this.conclusionDeadline !== null) this.conclusionDeadline += awayFor
    if (this.typingSince !== null) this.typingSince += awayFor
    if (this.typing) this.typing = { ...this.typing, showAt: this.typing.showAt + awayFor }
    this.tick()
  }

  /**
   * Voices: call with true when a panel line starts being read aloud, and with false once it has
   * finished or been cut off. Nobody else starts while a line is being spoken, and the waits a line
   * starts (the user's turn after an invitation, the conclusion countdown) count from when it has
   * been heard rather than from when it appeared.
   */
  setPanelSpeaking(speaking: boolean): void {
    if (speaking) {
      this.speakingSince ??= this.now()
      this.lastLineSpoken = true
      return
    }
    if (this.speakingSince === null) return
    this.finishSpeaking(this.now())
    // Move on straight away rather than at the next tick, unless the engine has been stopped.
    if (this.timer) this.tick()
  }

  /**
   * The "End GD" button: close now. Before time is up that ends the GD early; after time is up
   * the GD has run its full course, so skipping the conclusion still counts as finishing on time.
   */
  endNow(): void {
    const phase = this.snapshot.phase
    if (phase === 'ending' || phase === 'ended') return
    if (phase === 'conclusions' || phase === 'user_conclusion') this.close('time_up', SCRIPT.closing())
    else this.close('user_ended', SCRIPT.endedEarly())
  }

  /** Advance the GD. Runs on a timer; public so tests can drive it with a fake clock. */
  tick(): void {
    const phase = this.snapshot.phase
    if (phase === 'ended') return
    const now = this.now()
    if (this.speakingSince !== null && now - this.speakingSince > MAX_SPEAKING_MS) {
      console.warn('The voice never finished its line; carrying on without it')
      this.finishSpeaking(now)
    }
    this.updateClock(now)
    // While the user is away only the clock moves (and a GD that is already closing may finish).
    const away = this.awaySince !== null

    switch (phase) {
      case 'discussion':
        if (this.snapshot.secondsLeft <= 0) {
          this.beginConclusions(now)
          return
        }
        if (away) return
        this.maybeCutIn(now)
        this.advanceLines(now)
        this.maybeCallDirector(now)
        return

      case 'conclusions':
        if (away) return
        this.advanceLines(now)
        if (this.linesPending()) return
        if (!this.conclusionsRequested) {
          this.conclusionsRequested = true
          this.callDirector('conclusions', now)
        } else if (this.speakingSince === null && (this.conclusionsDone || now - this.conclusionsStartedAt > PANEL_CONCLUSIONS_TIMEOUT_MS)) {
          // The panel has concluded (and the last of them has finished speaking): the user's turn.
          this.inviteUserToConclude()
        }
        return

      case 'user_conclusion': {
        if (away) return
        this.advanceLines(now)
        const deadline = this.conclusionDeadline
        const stillTyping = this.typingSince !== null && deadline !== null && now < deadline + CONCLUSION_TYPING_GRACE_MS
        if (deadline !== null && now >= deadline && !stillTyping) this.close('time_up', SCRIPT.closing())
        return
      }

      case 'ending':
        this.advanceLines(now)
        // Finish once the closing line has been shown and, with voices on, heard. Waiting one more
        // tick after it appears gives the voice a moment to start reading it.
        if (!this.linesPending() && this.speakingSince === null && now - this.lastMessageAt >= TICK_MS) void this.finish()
        return
    }
  }

  // ---- Playing lines ----------------------------------------------------------------------

  private linesPending(): boolean {
    return this.typing !== null || this.queue.length > 0
  }

  private dropPendingLines(): void {
    this.queue = []
    this.typing = null
    this.requestSeq++
    this.inFlight = false
    if (this.snapshot.typingSpeaker) this.update({ typingSpeaker: null })
  }

  /** Easy mode, invitations and the user speaking: the panel holds back while waiting for the user. */
  private isHolding(now: number): boolean {
    return this.snapshot.phase === 'discussion' && (now < this.holdUntil || this.userSpeaking)
  }

  private advanceLines(now: number): void {
    // Nobody starts while a line is still being read aloud.
    if (this.speakingSince !== null) return

    // A cut-in is the one line that doesn't wait for the user.
    if (this.typing) {
      if (now >= this.typing.showAt && (!this.isHolding(now) || this.typing.flags.interruptsUser)) {
        const { speaker, message, flags } = this.typing
        this.typing = null
        this.publish({ speaker, content: message, flags })
      }
      return
    }

    const next = this.queue[0]
    if (!next || (this.isHolding(now) && !next.flags.interruptsUser)) return
    this.queue.shift()
    let showAt: number
    if (this.lastLineSpoken) {
      // Everyone has just heard the last line (and the voice has finished), so jump in quickly.
      showAt = now + spokenGapMs(this.settings.difficulty, this.random)
    } else {
      const gap = next.flags.source === 'script' ? 1_500 : staggerMs(next.message, this.settings.difficulty, this.random)
      showAt = Math.max(this.lastMessageAt + gap, now + MIN_TYPING_MS)
    }
    this.typing = { ...next, showAt }
    this.update({ typingSpeaker: next.speaker })
  }

  private publish(line: { speaker: Speaker; content: string; flags: MessageFlags }): void {
    const now = this.now()
    const message: ChatMessage = { id: crypto.randomUUID(), at: now, ...line }
    this.lastMessageAt = now
    // Set again by setPanelSpeaking(true) if the voice reads this line aloud.
    this.lastLineSpoken = false

    const patch: Partial<GdSnapshot> = { messages: [...this.snapshot.messages, message], typingSpeaker: null }

    if (line.speaker !== 'user') {
      this.userSilentTurns++
      this.silentSinceInvite++
    }
    if (line.flags.invitesUser) {
      this.invitesSinceUserSpoke++
      this.silentSinceInvite = 0
      if (this.snapshot.phase === 'user_conclusion') {
        this.conclusionDeadline = now + CONCLUSION_WINDOW_MS
        patch.conclusionSecondsLeft = CONCLUSION_WINDOW_MS / 1000
      } else {
        this.holdUntil = Math.max(this.holdUntil, now + PACE[this.settings.difficulty].waitAfterInviteMs)
      }
    }
    if (line.flags.source === 'script' && this.snapshot.messages.length === 0) {
      this.holdUntil = now + PACE[this.settings.difficulty].openingWaitMs
    }

    this.update(patch)
    this.save(message)
  }

  private scripted(message: string, invitesUser = false): QueuedLine {
    return { speaker: 'ananya', message, flags: { source: 'script', ...(invitesUser ? { invitesUser: true } : {}) } }
  }

  // ---- Asking the director ----------------------------------------------------------------

  private maybeCallDirector(now: number): void {
    if (this.inFlight || this.linesPending() || now < this.nextCallAt) return
    if (this.pendingReason !== 'user_spoke' && this.pendingReason !== 'user_typing' && this.isHolding(now)) return
    const someoneStarted = this.snapshot.messages.some(m => m.speaker !== 'ananya')
    this.callDirector(this.pendingReason ?? (someoneStarted ? 'continue' : 'open_floor'), now)
  }

  /** Medium/Hard: if the user has been typing for a long time, someone may cut in. */
  private maybeCutIn(now: number): void {
    const chance = PACE[this.settings.difficulty].cutInChance
    if (chance === 0 || this.typingSince === null || this.cutInDecided) return
    if (now - this.typingSince < CUT_IN_AFTER_TYPING_SECONDS * 1000) return
    this.cutInDecided = true
    if (this.random() >= chance) return

    this.dropPendingLines()
    this.holdUntil = 0
    this.pendingReason = 'user_typing'
    this.nextCallAt = Math.max(now, this.lastCallAt + MIN_DIRECTOR_GAP_MS)
  }

  private callDirector(reason: DirectorReason, now: number): void {
    const seq = ++this.requestSeq
    this.inFlight = true
    this.lastCallAt = now
    this.pendingReason = null

    const request = this.buildRequest(reason, now)
    this.deps.callDirector(request).then(
      response => this.onDirectorResponse(seq, reason, response),
      error => this.onDirectorError(seq, reason, error),
    )
  }

  private buildRequest(reason: DirectorReason, now: number): DirectorRequest {
    const messages = this.snapshot.messages
    const turnCounts: Record<Speaker, number> = { ananya: 0, vikram: 0, arjun: 0, meera: 0, kabir: 0, user: 0 }
    for (const m of messages) turnCounts[m.speaker]++

    const inviteThreshold =
      this.invitesSinceUserSpoke === 0 ? FIRST_INVITE_AFTER_SILENT_TURNS : REPEAT_INVITE_AFTER_SILENT_TURNS
    const canNudge = reason === 'continue' || reason === 'open_floor'

    return {
      topic: this.settings.topic,
      difficulty: this.settings.difficulty,
      durationMinutes: this.settings.durationMinutes,
      userName: this.settings.userName,
      secondsLeft: this.secondsLeftAt(now),
      reason,
      timeCheck: canNudge ? this.takeTimeCheck(now) : 'none',
      transcript: messages.slice(-LIMITS.transcriptLines).map(m => ({ speaker: m.speaker, content: m.content })),
      turnCounts,
      userSilentTurns: this.userSilentTurns,
      inviteUser: canNudge && this.silentSinceInvite >= inviteThreshold,
      userTypingSeconds: this.typingSince === null ? 0 : Math.round((now - this.typingSince) / 1000),
      maxTurns: reason === 'user_typing' ? 1 : reason === 'user_spoke' || reason === 'conclusions' ? 2 : LIMITS.maxTurns,
    }
  }

  private takeTimeCheck(now: number): TimeCheck {
    const secondsLeft = this.secondsLeftAt(now)
    if (!this.wrapUpDone && secondsLeft <= WRAP_UP_AT_SECONDS[this.settings.durationMinutes]) {
      this.wrapUpDone = true
      this.halfwayDone = true
      return 'wrap_up'
    }
    if (!this.halfwayDone && secondsLeft <= this.settings.durationMinutes * 30) {
      this.halfwayDone = true
      return 'halfway'
    }
    return 'none'
  }

  private onDirectorResponse(seq: number, reason: DirectorReason, response: DirectorResponse): void {
    if (seq !== this.requestSeq) return
    this.inFlight = false
    const now = this.now()

    if (response.status === 'rate_limited') {
      this.pendingReason ??= reason
      this.nextCallAt = now + Math.min(30_000, Math.max(3_000, response.retryAfterMs))
      if (this.snapshot.phase === 'conclusions') this.conclusionsDone = true
      this.update({ panelThinking: true })
      return
    }

    this.failures = 0
    this.nextCallAt = this.lastCallAt + MIN_DIRECTOR_GAP_MS
    const lines = response.turns.map<QueuedLine>(turn => ({
      speaker: turn.speaker,
      message: turn.message,
      flags: {
        source: response.source,
        ...(turn.interruptsUser ? { interruptsUser: true } : {}),
        ...(turn.invitesUser ? { invitesUser: true } : {}),
      },
    }))

    if (this.snapshot.phase === 'conclusions') {
      this.queue.push(...lines)
      this.conclusionsDone = true
    } else if (this.snapshot.phase === 'discussion') {
      this.queue = lines
    }
    this.update({ panelThinking: false, connectionProblem: false })
  }

  private onDirectorError(seq: number, reason: DirectorReason, error: unknown): void {
    if (seq !== this.requestSeq) return
    console.warn('Director request failed', error)
    this.inFlight = false
    this.failures++
    this.pendingReason ??= reason
    this.nextCallAt = this.now() + Math.min(20_000, 2_000 * 2 ** this.failures)
    if (this.snapshot.phase === 'conclusions') this.conclusionsDone = true
    this.update({ connectionProblem: this.failures >= 2 })
  }

  // ---- End of the GD ----------------------------------------------------------------------

  private beginConclusions(now: number): void {
    this.dropPendingLines()
    this.holdUntil = 0
    // If time ran out while the user was away, the panel's conclusions start once they are back.
    this.conclusionsStartedAt = this.awaySince ?? now
    this.queue.push(this.scripted(SCRIPT.askForConclusions()))
    this.update({ phase: 'conclusions' })
  }

  private inviteUserToConclude(): void {
    this.dropPendingLines()
    this.queue.push(this.scripted(SCRIPT.inviteUserToConclude(this.settings.userName), true))
    this.update({ phase: 'user_conclusion' })
  }

  private close(reason: EndReason, line: string): void {
    this.dropPendingLines()
    this.conclusionDeadline = null
    this.queue.push(this.scripted(line))
    this.update({ phase: 'ending', endReason: reason, conclusionSecondsLeft: null })
  }

  private async finish(): Promise<void> {
    if (this.finishing) return
    this.finishing = true
    this.stop()
    await this.saveChain
    try {
      await this.deps.endSession(this.snapshot.endReason ?? 'time_up')
    } catch (error) {
      console.warn('Could not mark the GD as ended', error)
      this.update({ saveProblem: true })
    }
    this.update({ phase: 'ended' })
  }

  // ---- Helpers ----------------------------------------------------------------------------

  /** The voice has finished a line: waits that started with that line now begin. */
  private finishSpeaking(now: number): void {
    const since = this.speakingSince
    if (since === null) return
    this.speakingSince = null
    const spokeFor = Math.min(now - since, MAX_SPEAKING_MS)
    if (this.holdUntil > since) this.holdUntil += spokeFor
    if (this.conclusionDeadline !== null) this.conclusionDeadline += spokeFor
    if (this.snapshot.phase === 'conclusions') this.conclusionsStartedAt += spokeFor
  }

  private save(message: ChatMessage): void {
    this.saveChain = this.saveChain
      .then(() => this.deps.saveMessage(message))
      .catch(error => {
        console.warn('Could not save a message', error)
        this.update({ saveProblem: true })
      })
  }

  private secondsLeftAt(now: number): number {
    const endsAt = this.settings.startedAt + this.settings.durationMinutes * 60_000
    return Math.max(0, Math.ceil((endsAt - now) / 1000))
  }

  private updateClock(now: number): void {
    const secondsLeft = this.secondsLeftAt(now)
    const deadline = this.conclusionDeadline
    // The conclusion countdown stands still while the invitation is being read aloud.
    const countFrom = this.speakingSince ?? now
    const conclusionSecondsLeft = deadline === null ? null : Math.max(0, Math.ceil((deadline - countFrom) / 1000))
    if (secondsLeft !== this.snapshot.secondsLeft || conclusionSecondsLeft !== this.snapshot.conclusionSecondsLeft) {
      this.update({ secondsLeft, conclusionSecondsLeft })
    }
  }

  private update(patch: Partial<GdSnapshot>): void {
    this.snapshot = { ...this.snapshot, ...patch }
    for (const listener of this.listeners) listener()
  }
}
