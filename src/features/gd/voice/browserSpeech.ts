import type { SpeechBackend } from './PanelVoice'

/** The browser's own speech, or null if this browser can't read text aloud. */
export function browserSpeech(): SpeechBackend | null {
  if (typeof window === 'undefined' || !window.speechSynthesis || typeof SpeechSynthesisUtterance === 'undefined') return null
  const synth = window.speechSynthesis
  // Chrome can lose the "finished" event of an utterance that nothing refers to any more,
  // so each one is kept here until it is done.
  const playing = new Set<SpeechSynthesisUtterance>()

  return {
    getVoices: () => synth.getVoices(),

    onVoicesChanged(listener) {
      synth.addEventListener('voiceschanged', listener)
      return () => synth.removeEventListener('voiceschanged', listener)
    },

    speak(request) {
      const utterance = new SpeechSynthesisUtterance(request.text)
      const voice = request.voice && synth.getVoices().find(v => v.voiceURI === request.voice?.voiceURI)
      if (voice) utterance.voice = voice
      utterance.lang = request.lang
      utterance.pitch = request.pitch
      utterance.rate = request.rate
      utterance.onstart = () => request.onStart()
      utterance.onend = () => {
        playing.delete(utterance)
        request.onEnd()
      }
      utterance.onerror = event => {
        playing.delete(utterance)
        request.onError(event.error)
      }
      playing.add(utterance)
      // Chrome sometimes leaves speech paused after the tab was in the background.
      if (synth.paused) synth.resume()
      synth.speak(utterance)
    },

    cancel() {
      playing.clear()
      // Only when something is playing: cancelling right before speaking can swallow the new line.
      if (synth.speaking || synth.pending) synth.cancel()
    },

    // Browsers without this API (older Safari) are assumed to allow speech.
    hasUserActivation: () => navigator.userActivation?.hasBeenActive ?? true,

    prime() {
      synth.speak(new SpeechSynthesisUtterance(''))
    },
  }
}
