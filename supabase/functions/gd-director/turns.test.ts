import { describe, expect, it } from 'vitest'
import type { DirectorRequest, DirectorTurn } from '../_shared/gd-contract.ts'
import { applyDirectorRules, fallbackTurns, parseDirectorRequest, parseDirectorTurns } from './turns.ts'

function request(overrides: Partial<DirectorRequest> = {}): DirectorRequest {
  return {
    topic: 'Is AI creating more jobs than it destroys?',
    difficulty: 'medium',
    durationMinutes: 5,
    userName: 'Riya',
    secondsLeft: 200,
    reason: 'continue',
    timeCheck: 'none',
    transcript: [{ speaker: 'ananya', content: 'Welcome everyone.' }],
    turnCounts: { ananya: 1, vikram: 0, arjun: 0, meera: 0, kabir: 0, user: 0 },
    userSilentTurns: 1,
    inviteUser: false,
    userTypingSeconds: 0,
    maxTurns: 3,
    ...overrides,
  }
}

function turn(speaker: DirectorTurn['speaker'], message = `${speaker} says something`, extra: Partial<DirectorTurn> = {}): DirectorTurn {
  return { speaker, message, interruptsUser: false, invitesUser: false, ...extra }
}

describe('parseDirectorRequest', () => {
  it('accepts a valid request and fills missing turn counts with 0', () => {
    const body = { ...request(), turnCounts: { vikram: 2 } }
    const result = parseDirectorRequest(body)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value.turnCounts).toEqual({ ananya: 0, vikram: 2, arjun: 0, meera: 0, kabir: 0, user: 0 })
  })

  it('rejects unknown difficulties, speakers and oversized transcripts', () => {
    expect(parseDirectorRequest({ ...request(), difficulty: 'insane' }).ok).toBe(false)
    expect(parseDirectorRequest({ ...request(), transcript: [{ speaker: 'hacker', content: 'hi' }] }).ok).toBe(false)
    const long = Array.from({ length: 25 }, () => ({ speaker: 'user', content: 'x' }))
    expect(parseDirectorRequest({ ...request(), transcript: long }).ok).toBe(false)
    expect(parseDirectorRequest('not an object').ok).toBe(false)
  })

  it('clamps maxTurns into 1..3', () => {
    const result = parseDirectorRequest({ ...request(), maxTurns: 10 })
    expect(result.ok && result.value.maxTurns).toBe(3)
  })
})

describe('parseDirectorTurns', () => {
  it('parses the expected shape', () => {
    const text = JSON.stringify({ turns: [turn('vikram', 'I disagree.')] })
    expect(parseDirectorTurns(text)).toEqual([turn('vikram', 'I disagree.')])
  })

  it('maps the letter the model uses to the stored speaker id', () => {
    const text = JSON.stringify({ turns: [{ speaker: 'B', message: 'I disagree.' }, { speaker: 'c', message: 'Roughly half.' }] })
    expect(parseDirectorTurns(text)).toEqual([turn('vikram', 'I disagree.'), turn('arjun', 'Roughly half.')])
  })

  it('handles code fences, a bare object and a leading speaker label', () => {
    const text = '```json\n{"speaker":"C","message":"**C**: Roughly 40% of tasks could change."}\n```'
    expect(parseDirectorTurns(text)).toEqual([turn('arjun', 'Roughly 40% of tasks could change.')])
    const old = '{"speaker":"Arjun","message":"Arjun: Roughly 40% of tasks could change."}'
    expect(parseDirectorTurns(old)).toEqual([turn('arjun', 'Roughly 40% of tasks could change.')])
  })

  it('keeps a line that only starts with a letter', () => {
    const text = JSON.stringify({ speaker: 'D', message: 'A-grade colleges are not the whole story.' })
    expect(parseDirectorTurns(text)).toEqual([turn('meera', 'A-grade colleges are not the whole story.')])
  })

  it('drops turns for unknown speakers or the user, and returns null when nothing is usable', () => {
    const text = JSON.stringify({ turns: [{ speaker: 'user', message: 'fake' }, { speaker: 'meera', message: '' }] })
    expect(parseDirectorTurns(text)).toBeNull()
    expect(parseDirectorTurns('Sorry, I cannot help with that.')).toBeNull()
  })
})

describe('applyDirectorRules', () => {
  it('never lets the same person speak twice in a row, including after the transcript', () => {
    const result = applyDirectorRules([turn('ananya'), turn('vikram'), turn('vikram'), turn('arjun')], request())
    expect(result.map(t => t.speaker)).toEqual(['vikram', 'arjun'])
  })

  it('only marks interruptions on a cut-in, and a cut-in is exactly one non-moderator line', () => {
    const normal = applyDirectorRules([turn('vikram', 'x', { interruptsUser: true })], request())
    expect(normal[0].interruptsUser).toBe(false)

    const cutIn = applyDirectorRules([turn('ananya'), turn('vikram'), turn('arjun')], request({ reason: 'user_typing', userTypingSeconds: 25 }))
    expect(cutIn).toEqual([turn('vikram', 'vikram says something', { interruptsUser: true })])
  })

  it('still cuts in when the only candidate is the person who spoke last', () => {
    const typing = request({ reason: 'user_typing', userTypingSeconds: 22, transcript: [{ speaker: 'vikram', content: 'Office wins.' }] })
    expect(applyDirectorRules([turn('vikram')], typing)).toEqual([turn('vikram', 'vikram says something', { interruptsUser: true })])
  })

  it('ends the batch on a line that invites the user', () => {
    const result = applyDirectorRules([turn('vikram', 'Riya, what do you think?', { invitesUser: true }), turn('arjun')], request())
    expect(result.map(t => t.speaker)).toEqual(['vikram'])
  })

  it('makes the moderator invite the user when an invite is due and the model forgot', () => {
    const result = applyDirectorRules([turn('vikram'), turn('arjun'), turn('kabir')], request({ inviteUser: true, userSilentTurns: 5 }))
    expect(result.map(t => t.speaker)).toEqual(['vikram', 'arjun', 'ananya'])
    expect(result.at(-1)).toMatchObject({ invitesUser: true })
    expect(result.at(-1)?.message).toContain('Riya')
  })

  it('keeps conclusions to two participants and never the moderator', () => {
    const result = applyDirectorRules(
      [turn('ananya'), turn('vikram', 'x', { invitesUser: true }), turn('arjun'), turn('kabir')],
      request({ reason: 'conclusions', transcript: [] }),
    )
    expect(result.map(t => t.speaker)).toEqual(['vikram', 'arjun'])
    expect(result.every(t => !t.invitesUser)).toBe(true)
  })
})

describe('fallbackTurns', () => {
  it('gives a neutral moderator line, and nothing for conclusions or cut-ins', () => {
    const [line] = fallbackTurns(request({ reason: 'user_spoke' }), () => 0)
    expect(line.speaker).toBe('ananya')
    expect(line.message).toContain('Riya')
    expect(fallbackTurns(request({ reason: 'conclusions' }))).toEqual([])
    expect(fallbackTurns(request({ reason: 'user_typing' }))).toEqual([])
  })
})
