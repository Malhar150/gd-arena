import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PAUSE_TO_SEND_MS, SpeechInput, type RecognitionBackend, type RecognitionHandlers } from './SpeechInput'
import type { RecognitionPiece } from './speechText'

/** A pretend recogniser: the test says what was heard and when the browser ends a run. */
class FakeRecognition implements RecognitionBackend {
  runs: { lang: string; handlers: RecognitionHandlers; started: boolean; aborted: boolean }[] = []
  failToStart = false

  create(lang: string, handlers: RecognitionHandlers) {
    const run = { lang, handlers, started: false, aborted: false }
    this.runs.push(run)
    return {
      start: () => {
        if (this.failToStart) throw new Error('InvalidStateError')
        run.started = true
      },
      abort: () => {
        run.aborted = true
      },
    }
  }

  get latest() {
    return this.runs.at(-1)!
  }

  hear(...pieces: [string, boolean][]) {
    this.latest.handlers.onResult(pieces.map(([transcript, isFinal]): RecognitionPiece => ({ transcript, isFinal })))
  }
}

function setup() {
  const recognition = new FakeRecognition()
  const input = new SpeechInput(recognition)
  const texts: string[] = []
  const done: string[] = []
  const listening: boolean[] = []
  input.setEvents({
    onText: text => texts.push(text),
    onDone: text => done.push(text),
    onListeningChange: value => listening.push(value),
  })
  return { recognition, input, texts, done, listening }
}

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('SpeechInput', () => {
  it('listens in Indian English and shows the words as they are heard', () => {
    const { recognition, input, texts, listening } = setup()
    input.start()
    expect(listening).toEqual([true])
    expect(recognition.latest).toMatchObject({ lang: 'en-IN', started: true })

    recognition.hear(['phones help', false])
    recognition.hear(['phones help students', true], ['take notes', false])
    expect(texts).toEqual(['phones help', 'phones help students take notes'])
  })

  it('sends what was said once the user pauses, not while they are still talking', () => {
    const { recognition, input, done, listening } = setup()
    input.start()
    recognition.hear(['phones help students', true])
    vi.advanceTimersByTime(PAUSE_TO_SEND_MS - 500)
    recognition.hear(['phones help students', true], ['take notes', false])
    vi.advanceTimersByTime(PAUSE_TO_SEND_MS - 500)
    expect(done).toEqual([])

    vi.advanceTimersByTime(500)
    expect(done).toEqual(['phones help students take notes'])
    expect(listening).toEqual([true, false])
    expect(recognition.latest.aborted).toBe(true)
  })

  it('stop() keeps what was heard for editing and sends nothing', () => {
    const { recognition, input, done, texts } = setup()
    input.start()
    recognition.hear(['phones help', true])
    input.stop()
    recognition.hear(['phones help a lot', true]) // late result from the stopped run
    vi.advanceTimersByTime(10_000)
    expect(done).toEqual([])
    expect(texts).toEqual(['phones help'])
    expect(input.getState().listening).toBe(false)
  })

  it('says so when it heard nothing at all', () => {
    const { recognition, input, done } = setup()
    input.start()
    recognition.latest.handlers.onError('no-speech')
    expect(input.getState()).toMatchObject({ listening: false, heardNothing: true })
    expect(done).toEqual([])
  })

  it('names the problem when the microphone is blocked or missing, or the service is unreachable', () => {
    const cases: [string, string][] = [
      ['not-allowed', 'denied'],
      ['audio-capture', 'no-mic'],
      ['network', 'network'],
      ['bad-grammar', 'unavailable'],
    ]
    for (const [error, problem] of cases) {
      const { recognition, input } = setup()
      input.start()
      recognition.latest.handlers.onError(error)
      expect(input.getState()).toMatchObject({ listening: false, problem })
    }
  })

  it('carries on in a new run when the browser stops by itself mid-turn, keeping the words', () => {
    const { recognition, input, texts, done } = setup()
    input.start()
    recognition.hear(['phones help', true])
    recognition.latest.handlers.onEnd()
    expect(recognition.runs).toHaveLength(2)

    recognition.hear(['students focus', true])
    expect(texts.at(-1)).toBe('phones help students focus')
    vi.advanceTimersByTime(PAUSE_TO_SEND_MS)
    expect(done).toEqual(['phones help students focus'])
  })

  it('falls back to US English if Indian English is not available', () => {
    const { recognition, input } = setup()
    input.start()
    recognition.latest.handlers.onError('language-not-supported')
    expect(recognition.latest.lang).toBe('en-US')
    expect(input.getState().listening).toBe(true)
  })

  it('reports a recogniser that will not start', () => {
    const { recognition, input, listening } = setup()
    recognition.failToStart = true
    input.start()
    expect(input.getState()).toMatchObject({ listening: false, problem: 'unavailable' })
    expect(listening).toEqual([true, false])
  })

  it('ignores the end of a run it stopped itself', () => {
    const { recognition, input } = setup()
    input.start()
    input.stop()
    recognition.latest.handlers.onEnd()
    expect(recognition.runs).toHaveLength(1)
  })
})
