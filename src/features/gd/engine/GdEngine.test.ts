import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { applyDirectorRules } from '../../../../supabase/functions/gd-director/turns.ts'
import type { DirectorRequest, DirectorResponse, DirectorTurn } from '../contract'
import { GdEngine } from './GdEngine'
import type { ChatMessage, EndReason, GdSettings } from './types'

const START = new Date('2026-12-12T10:00:00Z').getTime()

function line(speaker: DirectorTurn['speaker'], message: string, extra: Partial<DirectorTurn> = {}): DirectorTurn {
  return { speaker, message, interruptsUser: false, invitesUser: false, ...extra }
}

/** A stand-in for the Edge Function: canned "model output", passed through the server's real rules. */
function cannedModel(request: DirectorRequest): DirectorTurn[] {
  switch (request.reason) {
    case 'conclusions':
      return [line('vikram', 'To conclude, office wins.'), line('arjun', 'Data roughly says hybrid.')]
    case 'user_typing':
      return [line('vikram', 'Sorry, let me jump in here.')]
    default:
      return [line('vikram', 'Point one from B.'), line('arjun', 'Roughly half agree.'), line('kabir', 'Speaking of cricket...')]
  }
}

function setup(options: { difficulty?: GdSettings['difficulty']; respond?: (r: DirectorRequest) => DirectorResponse } = {}) {
  const requests: DirectorRequest[] = []
  const saved: ChatMessage[] = []
  const ended: EndReason[] = []
  const engine = new GdEngine(
    { topic: 'Work from home vs office', difficulty: options.difficulty ?? 'medium', durationMinutes: 5, userName: 'Riya', startedAt: START },
    [],
    {
      callDirector: async request => {
        requests.push(request)
        return options.respond?.(request) ?? { status: 'ok', source: 'llm', turns: applyDirectorRules(cannedModel(request), request) }
      },
      saveMessage: async message => {
        saved.push(message)
      },
      endSession: async reason => {
        ended.push(reason)
      },
      random: () => 0.5,
    },
  )
  const speakers = () => engine.getSnapshot().messages.map(m => m.speaker)
  return { engine, requests, saved, ended, speakers }
}

const advance = (ms: number) => vi.advanceTimersByTimeAsync(ms)

/**
 * Stands in for the room's voice: reads every new panel line aloud for `ms`, and stops when the
 * user speaks or the GD is closing. Like the room, it reacts after the engine has finished what it
 * was doing, not in the middle of it.
 */
function readAloud(engine: GdEngine, ms: number) {
  let seen = engine.getSnapshot().messages.length
  let phase = engine.getSnapshot().phase
  let line = 0
  engine.subscribe(() => {
    const snapshot = engine.getSnapshot()
    const closing = snapshot.phase === 'ending' && phase !== 'ending'
    phase = snapshot.phase
    if (snapshot.messages.length === seen && !closing) return
    const latest = snapshot.messages.length > seen ? snapshot.messages.at(-1) : undefined
    seen = snapshot.messages.length
    const id = ++line
    queueMicrotask(() => {
      if (!latest || latest.speaker === 'user') return engine.setPanelSpeaking(false)
      engine.setPanelSpeaking(true)
      setTimeout(() => {
        if (id === line) engine.setPanelSpeaking(false)
      }, ms)
    })
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(START)
})

afterEach(() => {
  vi.useRealTimers()
})

describe('GdEngine', () => {
  it('opens with the moderator, then gives the user a chance to start first', async () => {
    const { engine, requests, speakers } = setup()
    engine.start()
    expect(engine.getSnapshot().typingSpeaker).toBe('ananya')

    await advance(2_000)
    expect(speakers()).toEqual(['ananya'])
    expect(engine.getSnapshot().messages[0].content).toContain('Work from home vs office')

    await advance(5_000)
    expect(requests).toHaveLength(0)

    await advance(4_000)
    expect(requests.map(r => r.reason)).toEqual(['open_floor'])
    engine.stop()
  })

  it('plays the panel lines one at a time, 1.5 to 4 seconds apart, with a typing indicator first', async () => {
    const { engine, speakers } = setup()
    engine.start()
    await advance(10_000)
    expect(engine.getSnapshot().typingSpeaker).toBe('vikram')

    await advance(25_000)
    const messages = engine.getSnapshot().messages
    expect(speakers().slice(0, 4)).toEqual(['ananya', 'vikram', 'arjun', 'kabir'])
    for (let i = 2; i < 4; i++) {
      const gap = messages[i].at - messages[i - 1].at
      expect(gap).toBeGreaterThanOrEqual(1_500)
      expect(gap).toBeLessThanOrEqual(4_250)
    }
    engine.stop()
  })

  it('drops unplayed lines when the user speaks, and the panel reacts to the user', async () => {
    const { engine, requests, speakers } = setup()
    engine.start()
    await advance(13_000) // opening, then B's line is being typed or shown
    expect(engine.sendUserMessage('  I think hybrid works best for Tier-2 cities.  ')).toBe(true)

    const afterUser = speakers()
    expect(afterUser.at(-1)).toBe('user')
    expect(engine.getSnapshot().typingSpeaker).toBeNull()

    await advance(3_000)
    const last = requests.at(-1)!
    expect(last.reason).toBe('user_spoke')
    expect(last.transcript.at(-1)).toEqual({ speaker: 'user', content: 'I think hybrid works best for Tier-2 cities.' })
    expect(last.maxTurns).toBe(2)
    engine.stop()
  })

  it('makes the moderator invite a silent user after four panel lines', async () => {
    const { engine, requests } = setup()
    engine.start()
    await advance(60_000)

    const inviteRequest = requests.find(r => r.inviteUser)
    expect(inviteRequest?.userSilentTurns).toBeGreaterThanOrEqual(4)
    const invite = engine.getSnapshot().messages.find(m => m.flags.invitesUser)
    expect(invite?.speaker).toBe('ananya')
    expect(invite?.content).toContain('Riya')
    engine.stop()
  })

  it('on Hard, cuts in when the user has been typing for 20 seconds', async () => {
    const { engine, requests } = setup({ difficulty: 'hard' })
    engine.start()
    await advance(8_000)
    engine.setUserTyping(true)
    await advance(19_000)
    expect(requests.some(r => r.reason === 'user_typing')).toBe(false)

    await advance(6_000)
    const cutInRequest = requests.find(r => r.reason === 'user_typing')
    expect(cutInRequest?.userTypingSeconds).toBeGreaterThanOrEqual(20)
    const cutIn = engine.getSnapshot().messages.find(m => m.flags.interruptsUser)
    expect(cutIn?.content).toBe('Sorry, let me jump in here.')
    engine.stop()
  })

  it('on Easy, never cuts in and holds the panel back while the user types', async () => {
    const { engine, requests, speakers } = setup({ difficulty: 'easy' })
    engine.start()
    await advance(2_000)
    engine.setUserTyping(true)
    await advance(24_000)
    expect(speakers()).toEqual(['ananya'])
    expect(requests.some(r => r.reason === 'user_typing')).toBe(false)
    engine.stop()
  })

  it('shows "the panel is thinking" when rate limited, then recovers', async () => {
    let limited = true
    const { engine, speakers } = setup({
      respond: request =>
        limited
          ? { status: 'rate_limited', retryAfterMs: 5_000 }
          : { status: 'ok', source: 'llm', turns: applyDirectorRules(cannedModel(request), request) },
    })
    engine.start()
    await advance(11_000)
    expect(engine.getSnapshot().panelThinking).toBe(true)

    limited = false
    await advance(10_000)
    expect(engine.getSnapshot().panelThinking).toBe(false)
    expect(speakers()).toContain('vikram')
    engine.stop()
  })

  it('at time up: asks for conclusions, lets the user conclude, closes and saves everything in order', async () => {
    const { engine, saved, ended, speakers } = setup()
    engine.start()
    await advance(5 * 60_000 + 1_000)
    expect(engine.getSnapshot().phase).toBe('conclusions')

    await advance(20_000)
    expect(engine.getSnapshot().phase).toBe('user_conclusion')
    const messages = engine.getSnapshot().messages
    expect(messages.at(-1)?.content).toBe('Riya, would you like to conclude for us?')
    expect(messages.slice(-3, -1).map(m => m.speaker)).toEqual(['vikram', 'arjun'])
    expect(engine.getSnapshot().conclusionSecondsLeft).toBeGreaterThan(40)

    expect(engine.sendUserMessage('To conclude, hybrid balances productivity and culture.')).toBe(true)
    await advance(5_000)

    expect(engine.getSnapshot().phase).toBe('ended')
    expect(ended).toEqual(['time_up'])
    const conclusion = engine.getSnapshot().messages.find(m => m.flags.isConclusion)
    expect(conclusion?.speaker).toBe('user')
    expect(speakers().at(-1)).toBe('ananya')
    expect(saved.map(m => m.id)).toEqual(engine.getSnapshot().messages.map(m => m.id))
  })

  it('closes anyway if the user does not conclude within a minute', async () => {
    const { engine, ended } = setup()
    engine.start()
    await advance(5 * 60_000 + 25_000)
    expect(engine.getSnapshot().phase).toBe('user_conclusion')
    await advance(65_000)
    expect(engine.getSnapshot().phase).toBe('ended')
    expect(ended).toEqual(['time_up'])
  })

  it('waits while the user is away from the tab, then carries on where it left off', async () => {
    const { engine, requests } = setup()
    engine.start()
    await advance(15_000)
    const shown = engine.getSnapshot().messages.length
    const asked = requests.length
    expect(shown).toBeGreaterThan(1)

    engine.setAway(true)
    await advance(90_000)
    expect(engine.getSnapshot().messages).toHaveLength(shown)
    expect(requests).toHaveLength(asked)
    expect(engine.getSnapshot().secondsLeft).toBeLessThanOrEqual(5 * 60 - 105)

    engine.setAway(false)
    await advance(6_000)
    expect(engine.getSnapshot().messages.length).toBeGreaterThan(shown)
    engine.stop()
  })

  it('does not close the conclusion window while the user is away', async () => {
    const { engine, ended } = setup()
    engine.start()
    await advance(5 * 60_000 + 25_000)
    expect(engine.getSnapshot().phase).toBe('user_conclusion')
    const left = engine.getSnapshot().conclusionSecondsLeft!

    engine.setAway(true)
    await advance(5 * 60_000)
    expect(engine.getSnapshot().phase).toBe('user_conclusion')

    engine.setAway(false)
    expect(engine.getSnapshot().conclusionSecondsLeft).toBe(left)
    expect(engine.sendUserMessage('To conclude, hybrid wins.')).toBe(true)
    await advance(5_000)
    expect(ended).toEqual(['time_up'])
  })

  it('if time runs out while the user is away, the conclusions start when they are back', async () => {
    const { engine, speakers } = setup()
    engine.start()
    await advance(4 * 60_000)
    engine.setAway(true)
    await advance(3 * 60_000)
    expect(engine.getSnapshot().phase).toBe('conclusions')
    const before = speakers().length

    engine.setAway(false)
    await advance(25_000)
    expect(speakers().length).toBeGreaterThan(before)
    expect(engine.getSnapshot().phase).toBe('user_conclusion')
  })

  it('survives being stopped and started again (React StrictMode does this) without repeating the opening', async () => {
    const { engine, speakers } = setup()
    engine.start()
    engine.stop()
    engine.start()
    await advance(12_000)
    expect(speakers().filter(s => s === 'ananya')).toHaveLength(1)
    expect(speakers()).toContain('vikram')
    engine.stop()
  })

  it('"End GD" closes straight away', async () => {
    const { engine, ended, speakers } = setup()
    engine.start()
    await advance(15_000)
    engine.endNow()
    await advance(3_000)
    expect(engine.getSnapshot().phase).toBe('ended')
    expect(engine.getSnapshot().endReason).toBe('user_ended')
    expect(ended).toEqual(['user_ended'])
    expect(speakers().at(-1)).toBe('ananya')
    expect(engine.sendUserMessage('too late')).toBe(false)
  })
  it('while the user is speaking, the panel holds back, then carries on when they stop', async () => {
    const { engine, requests, speakers } = setup()
    engine.start()
    await advance(2_000)
    engine.setUserSpeaking(true)
    await advance(15_000)
    expect(speakers()).toEqual(['ananya'])
    expect(requests).toHaveLength(0)

    // Nothing was sent, so this is like typing and deleting: the wait that started stretched to 20 s.
    engine.setUserSpeaking(false)
    engine.setUserTyping(false)
    await advance(10_000)
    expect(speakers()).toContain('vikram')
    engine.stop()
  })

  it('on Hard, someone still cuts in on a long spoken point', async () => {
    const { engine, requests } = setup({ difficulty: 'hard' })
    engine.start()
    await advance(2_000)
    engine.setUserSpeaking(true)
    await advance(19_000)
    expect(requests).toHaveLength(0)

    await advance(4_000)
    expect(requests.map(r => r.reason)).toEqual(['user_typing'])
    const cutIn = engine.getSnapshot().messages.at(-1)
    expect(cutIn?.flags.interruptsUser).toBe(true)
    engine.stop()
  })

  describe('with voices on', () => {
    it('the next panellist waits until the line has been read aloud, then comes in quickly', async () => {
      const { engine } = setup()
      readAloud(engine, 6_000)
      engine.start()
      await advance(60_000)

      const messages = engine.getSnapshot().messages
      expect(messages.length).toBeGreaterThanOrEqual(4)
      for (let i = 2; i < 4; i++) {
        const gap = messages[i].at - messages[i - 1].at
        expect(gap).toBeGreaterThanOrEqual(6_000)
        expect(gap).toBeLessThanOrEqual(6_000 + 1_500)
      }
      engine.stop()
    })

    it('the wait for the user after the opening starts once the opening has been heard', async () => {
      const { engine, requests } = setup()
      readAloud(engine, 6_000)
      engine.start()
      await advance(14_000) // opening shown at 1.5 s, heard by 7.5 s, then 8 s for the user
      expect(requests).toHaveLength(0)

      await advance(3_000)
      expect(requests.map(r => r.reason)).toEqual(['open_floor'])
      engine.stop()
    })

    it('a message from the user cuts the speaking panellist off', async () => {
      const { engine, requests, speakers } = setup()
      readAloud(engine, 30_000)
      engine.start()
      await advance(5_000) // the opening is still being read aloud
      expect(engine.sendUserMessage('Hybrid is the answer.')).toBe(true)

      await advance(4_000)
      expect(requests.at(-1)?.reason).toBe('user_spoke')
      expect(speakers()).toEqual(['ananya', 'user', 'vikram'])
      engine.stop()
    })

    it('the conclusion countdown starts once the invitation has been heard', async () => {
      const { engine, ended } = setup()
      readAloud(engine, 3_000)
      engine.start()
      await advance(5 * 60_000)
      for (let i = 0; i < 400 && engine.getSnapshot().conclusionSecondsLeft === null; i++) await advance(250)
      expect(engine.getSnapshot().phase).toBe('user_conclusion')
      expect(engine.getSnapshot().conclusionSecondsLeft).toBe(60)

      await advance(2_500)
      expect(engine.getSnapshot().conclusionSecondsLeft).toBe(60) // still being read aloud

      await advance(60_000)
      expect(engine.getSnapshot().phase).toBe('user_conclusion') // a minute from when it was heard
      await advance(8_000)
      expect(ended).toEqual(['time_up'])
    })

    it('waits for the closing line to be heard before ending', async () => {
      const { engine, ended } = setup()
      readAloud(engine, 4_000)
      engine.start()
      await advance(20_000)
      engine.endNow()

      await advance(4_000)
      expect(engine.getSnapshot().phase).toBe('ending')
      await advance(3_000)
      expect(engine.getSnapshot().phase).toBe('ended')
      expect(ended).toEqual(['user_ended'])
    })

    it('carries on if the voice never says it has finished', async () => {
      const { engine, speakers } = setup()
      let started = false
      engine.subscribe(() => {
        if (started || engine.getSnapshot().messages.length !== 1) return
        started = true
        queueMicrotask(() => engine.setPanelSpeaking(true)) // ...and never false
      })
      engine.start()
      await advance(80_000)
      expect(speakers()).toEqual(['ananya'])

      await advance(30_000)
      expect(speakers()).toContain('vikram')
      engine.stop()
    })
  })
})
