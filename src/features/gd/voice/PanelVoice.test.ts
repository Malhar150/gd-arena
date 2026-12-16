import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PanelVoice, START_TIMEOUT_MS, type SpeechBackend, type SpeechRequest } from './PanelVoice'
import type { VoiceInfo } from './voices'

const voice = (name: string, lang = 'en-IN'): VoiceInfo => ({ name, lang, voiceURI: name, localService: true })

/** A pretend speechSynthesis: records what it was asked to say, and the test decides what happens. */
class FakeSpeech implements SpeechBackend {
  voices: VoiceInfo[] = [voice('Microsoft Heera - English (India)'), voice('Microsoft Ravi - English (India)')]
  activated = true
  requests: SpeechRequest[] = []
  cancels = 0
  primes = 0
  voicesChanged: (() => void) | null = null

  getVoices = () => this.voices
  onVoicesChanged(listener: () => void) {
    this.voicesChanged = listener
    return () => {
      this.voicesChanged = null
    }
  }
  speak(request: SpeechRequest) {
    this.requests.push(request)
  }
  cancel() {
    this.cancels++
  }
  hasUserActivation = () => this.activated
  prime() {
    this.primes++
  }

  /** The newest piece plays to the end. */
  playLatest() {
    const request = this.requests.at(-1)!
    request.onStart()
    request.onEnd()
  }
}

function setup() {
  const speech = new FakeSpeech()
  const voice = new PanelVoice(speech)
  const speaking: boolean[] = []
  voice.attach(value => speaking.push(value))
  return { speech, voice, speaking }
}

const LONG_LINE =
  'Work from home saves hours of commuting every single week for most people in our big cities. ' +
  'But the real question is whether teams can still learn from each other when nobody meets, and I doubt it. ' +
  'Juniors especially lose out.'

beforeEach(() => {
  vi.useFakeTimers()
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PanelVoice', () => {
  it("reads a line in the panellist's own voice, piece by piece, and says when it starts and ends", () => {
    const { speech, voice, speaking } = setup()
    voice.speak('vikram', LONG_LINE, 'line-1')

    expect(speaking).toEqual([true])
    expect(voice.getState()).toMatchObject({ speaker: 'vikram', lineId: 'line-1' })
    const first = speech.requests[0]
    expect(first.voice?.name).toBe('Microsoft Ravi - English (India)')
    expect(first).toMatchObject({ pitch: 0.9, rate: 1.15, lang: 'en-IN' })

    speech.playLatest()
    expect(speech.requests).toHaveLength(2)
    expect(speaking).toEqual([true])

    speech.playLatest()
    expect(speaking).toEqual([true, false])
    expect(voice.getState().speaker).toBeNull()
  })

  it('stop() cuts the line off, and late events from it change nothing', () => {
    const { speech, voice, speaking } = setup()
    voice.speak('ananya', LONG_LINE)
    voice.stop()
    expect(speaking).toEqual([true, false])
    expect(speech.cancels).toBeGreaterThan(0)

    speech.requests[0].onEnd()
    speech.requests[0].onError('interrupted')
    expect(speech.requests).toHaveLength(1)
    expect(speaking).toEqual([true, false])
  })

  it('a new line replaces the old one without a gap in "speaking"', () => {
    const { speech, voice, speaking } = setup()
    voice.speak('ananya', 'Good morning, everyone.')
    voice.speak('kabir', 'Speaking of cricket, did anyone watch the match?')
    expect(speaking).toEqual([true, true])
    expect(voice.getState().speaker).toBe('kabir')

    speech.requests[0].onEnd() // the old line's late end
    expect(speaking).toEqual([true, true])
    speech.playLatest()
    expect(speaking).toEqual([true, true, false])
  })

  it('before any click on the page, stays quiet and says the browser is blocking it', () => {
    const { speech, voice, speaking } = setup()
    speech.activated = false
    voice.speak('ananya', 'Good morning, everyone.')
    expect(speech.requests).toHaveLength(0)
    expect(speaking).toEqual([])
    expect(voice.getState().problem).toBe('blocked')

    speech.activated = true // the user clicked or typed
    voice.speak('vikram', 'Let me be blunt.')
    expect(voice.getState().problem).toBeNull()
    expect(speech.requests).toHaveLength(1)
  })

  it('when the browser refuses ("not-allowed"), moves on and offers "Turn on"', () => {
    const { speech, voice, speaking } = setup()
    voice.speak('ananya', 'Good morning, everyone.')
    speech.requests[0].onError('not-allowed')
    expect(speaking).toEqual([true, false])
    expect(voice.getState().problem).toBe('blocked')

    voice.speak('vikram', 'Let me be blunt.')
    expect(speech.requests).toHaveLength(1) // doesn't keep trying

    voice.unlock()
    expect(speech.primes).toBe(1)
    expect(voice.getState().problem).toBeNull()
    voice.speak('vikram', 'Let me be blunt.')
    expect(speech.requests).toHaveLength(2)
  })

  it('if lines never start playing, moves on each time and finally gives up', () => {
    const { voice, speaking } = setup()
    voice.speak('ananya', 'Good morning, everyone.')
    vi.advanceTimersByTime(START_TIMEOUT_MS)
    expect(speaking).toEqual([true, false])
    expect(voice.getState().problem).toBeNull() // once can be a hiccup

    voice.speak('vikram', 'Let me be blunt.')
    vi.advanceTimersByTime(START_TIMEOUT_MS)
    expect(voice.getState().problem).toBe('blocked') // never played: maybe it needs a click

    voice.unlock()
    voice.speak('arjun', 'Let us break this down.')
    vi.advanceTimersByTime(START_TIMEOUT_MS)
    voice.speak('meera', 'One thing.')
    vi.advanceTimersByTime(START_TIMEOUT_MS)
    expect(voice.getState().problem).toBe('unavailable')
  })

  it('moves on if a line starts but its end is never reported', () => {
    const { speech, voice, speaking } = setup()
    voice.speak('meera', 'One short thought.')
    speech.requests[0].onStart()
    vi.advanceTimersByTime(4_000)
    expect(speaking).toEqual([true])

    vi.advanceTimersByTime(4_000)
    expect(speaking).toEqual([true, false])
    expect(voice.getState().problem).toBeNull()
  })

  it('picks voices again when the browser finishes loading them', () => {
    const { speech, voice: panelVoice } = setup()
    speech.voices = []
    speech.voicesChanged?.()
    panelVoice.speak('meera', 'One thing.')
    expect(speech.requests[0].voice).toBeNull()

    speech.voices = [voice('Microsoft Heera - English (India)')]
    speech.voicesChanged?.()
    panelVoice.speak('meera', 'One thing.')
    expect(speech.requests[1].voice?.name).toBe('Microsoft Heera - English (India)')
  })

  it('detach() goes quiet without telling anyone, and stops watching the voices', () => {
    const { speech, voice, speaking } = setup()
    voice.speak('ananya', 'Good morning, everyone.')
    voice.detach()
    expect(speaking).toEqual([true])
    expect(voice.getState().speaker).toBeNull()
    expect(speech.voicesChanged).toBeNull()
  })
})
