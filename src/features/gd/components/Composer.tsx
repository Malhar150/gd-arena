import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { buttonClass } from '../../../components/ui/button'
import { LIMITS } from '../contract'
import type { MicProblem } from '../voice/SpeechInput'
import { joinText, tidySpeech } from '../voice/speechText'
import { useSpeechInput } from '../voice/useSpeechInput'

interface ComposerProps {
  disabled?: boolean
  placeholder: string
  /** Returns false if the message was not accepted, so the draft is kept. `spoken`: it came from the mic. */
  onSend: (text: string, spoken: boolean) => boolean
  /** True while there is unsent text in the box. */
  onTypingChange: (isTyping: boolean) => void
  /** The mic went on or off. The room holds the panel and silences its voices while you speak. */
  onSpeakingChange?: (speaking: boolean) => void
  /** A panellist started speaking (someone cut in): the mic stops, so it doesn't hear them. */
  panelSpeaking?: boolean
}

const MIC_PROBLEMS: Record<MicProblem, string> = {
  denied: 'The microphone is blocked. Allow it from the icon in the address bar, or type instead.',
  'no-mic': 'No microphone was found. You can type instead.',
  network: "Speech-to-text couldn't reach its service. What you said so far is in the box.",
  unavailable: "Speech-to-text isn't working in this browser. You can type instead.",
}

function MicIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5 11a7 7 0 0 0 14 0" />
      <path d="M12 18v3" />
    </svg>
  )
}

/**
 * The message box. Enter sends, Shift+Enter adds a new line. In Chrome, Edge and Safari a mic button
 * lets you speak instead: your words appear in the box as you talk, and they are sent once you pause.
 */
export function Composer({ disabled = false, placeholder, onSend, onTypingChange, onSpeakingChange, panelSpeaking = false }: ComposerProps) {
  const [draft, setDraftState] = useState('')
  // A copy of the draft for the mic's callbacks, which can run between renders.
  const draftRef = useRef('')
  // What was typed before the mic went on: what you say is added after it.
  const typedBeforeMic = useRef('')
  const usedMic = useRef(false)

  function setDraft(text: string) {
    draftRef.current = text
    setDraftState(text)
    onTypingChange(text.trim().length > 0)
  }

  function submit(text: string) {
    if (!text.trim() || disabled) return
    if (onSend(text, usedMic.current)) {
      usedMic.current = false
      setDraft('')
    }
  }

  const mic = useSpeechInput({
    onListeningChange: listening => {
      onSpeakingChange?.(listening)
      if (listening) return
      // Whatever was heard stays in the box, tidied, to edit or send. Setting the draft also tells the
      // room whether anything is left unsent: if the mic heard nothing, you are no longer "typing".
      setDraft(usedMic.current ? tidySpeech(draftRef.current) : draftRef.current)
    },
    onText: text => {
      usedMic.current = true
      setDraft(joinText(typedBeforeMic.current, text))
    },
    onDone: text => submit(tidySpeech(joinText(typedBeforeMic.current, text))),
  })
  const { listening, stop: stopMic } = mic

  // Someone cut in out loud, or the GD is closing: stop listening and keep the words.
  useEffect(() => {
    if (listening && (panelSpeaking || disabled)) stopMic()
  }, [listening, panelSpeaking, disabled, stopMic])

  function toggleMic() {
    if (listening) return mic.stop()
    typedBeforeMic.current = draftRef.current
    mic.start()
  }

  function send(event?: FormEvent) {
    event?.preventDefault()
    if (listening) mic.stop()
    submit(draftRef.current)
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) send(event)
  }

  const status = listening
    ? 'Listening… pause for a moment to send, or tap the mic to stop and edit.'
    : mic.problem
      ? MIC_PROBLEMS[mic.problem]
      : mic.heardNothing
        ? "Didn't catch anything. Tap the mic and try again."
        : null

  return (
    <form onSubmit={send} className="border-t border-white/10 bg-zinc-950/80 px-4 py-3 backdrop-blur sm:px-6">
      <div className="mx-auto flex max-w-3xl items-end gap-3">
        <label htmlFor="gd-message" className="sr-only">
          Your message
        </label>
        <textarea
          id="gd-message"
          rows={2}
          value={draft}
          maxLength={LIMITS.lineLength}
          disabled={disabled}
          readOnly={listening}
          placeholder={listening ? 'Listening…' : placeholder}
          onKeyDown={onKeyDown}
          onChange={event => {
            // Emptied by hand: whatever comes next is typed.
            if (!event.target.value.trim()) usedMic.current = false
            setDraft(event.target.value)
          }}
          className="max-h-40 min-h-[52px] flex-1 resize-none rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[15px] text-white placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/30 disabled:opacity-50"
        />
        {mic.supported && (
          <button
            type="button"
            onClick={toggleMic}
            disabled={disabled}
            aria-pressed={listening}
            aria-label="Speak instead of typing"
            title={listening ? 'Stop listening' : 'Speak instead of typing'}
            className={`inline-flex h-[52px] w-[52px] shrink-0 items-center justify-center rounded-xl transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 disabled:cursor-not-allowed disabled:opacity-50 ${
              listening
                ? 'bg-rose-500 text-white ring-4 ring-rose-500/30 motion-safe:animate-pulse'
                : 'border border-white/15 bg-white/5 text-zinc-100 hover:bg-white/10'
            }`}
          >
            <MicIcon />
          </button>
        )}
        <button type="submit" disabled={disabled || !draft.trim()} className={buttonClass('primary', 'h-[52px]')}>
          Send
        </button>
      </div>
      {status && (
        <p aria-live="polite" className={`mx-auto mt-2 max-w-3xl text-xs ${mic.problem ? 'text-amber-200' : 'text-zinc-400'}`}>
          {status}
        </p>
      )}
    </form>
  )
}
