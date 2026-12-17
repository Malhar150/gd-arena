import type { RecognitionBackend } from './SpeechInput'

// The parts of the browser's SpeechRecognition this app uses. Declared here because not every
// TypeScript DOM library has them, and Chrome and Safari still name the class webkitSpeechRecognition.
interface BrowserRecognitionResult {
  readonly isFinal: boolean
  readonly 0?: { readonly transcript: string }
}
interface BrowserRecognition {
  lang: string
  continuous: boolean
  interimResults: boolean
  maxAlternatives: number
  onresult: ((event: { readonly results: ArrayLike<BrowserRecognitionResult> }) => void) | null
  onerror: ((event: { readonly error: string }) => void) | null
  onend: (() => void) | null
  start(): void
  abort(): void
}
type RecognitionClass = new () => BrowserRecognition

function recognitionClass(): RecognitionClass | null {
  if (typeof window === 'undefined') return null
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

/** The browser's speech recognition, or null if it has none (Firefox, for one). */
export function browserRecognition(): RecognitionBackend | null {
  const Recognition = recognitionClass()
  if (!Recognition) return null
  return {
    create(lang, handlers) {
      const recognition = new Recognition()
      recognition.lang = lang
      // Keep listening through short pauses; SpeechInput decides when the turn is over.
      recognition.continuous = true
      recognition.interimResults = true
      recognition.maxAlternatives = 1
      recognition.onresult = event =>
        handlers.onResult(Array.from(event.results, result => ({ transcript: result[0]?.transcript ?? '', isFinal: result.isFinal })))
      recognition.onerror = event => handlers.onError(event.error)
      recognition.onend = () => handlers.onEnd()
      return {
        start: () => recognition.start(),
        abort: () => recognition.abort(),
      }
    },
  }
}
