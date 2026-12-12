import { useState, type FormEvent, type KeyboardEvent } from 'react'
import { buttonClass } from '../../../components/ui/button'
import { LIMITS } from '../contract'

interface ComposerProps {
  disabled?: boolean
  placeholder: string
  /** Returns false if the message was not accepted, so the draft is kept. */
  onSend: (text: string) => boolean
  /** True while there is unsent text in the box. */
  onTypingChange: (isTyping: boolean) => void
}

/** The message box. Enter sends, Shift+Enter adds a new line. */
export function Composer({ disabled = false, placeholder, onSend, onTypingChange }: ComposerProps) {
  const [draft, setDraft] = useState('')

  function send(event?: FormEvent) {
    event?.preventDefault()
    if (!draft.trim() || disabled) return
    if (onSend(draft)) {
      setDraft('')
      onTypingChange(false)
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) send(event)
  }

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
          placeholder={placeholder}
          onKeyDown={onKeyDown}
          onChange={event => {
            setDraft(event.target.value)
            onTypingChange(event.target.value.trim().length > 0)
          }}
          className="max-h-40 min-h-[52px] flex-1 resize-none rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-[15px] text-white placeholder:text-zinc-500 focus:border-violet-400 focus:outline-none focus:ring-2 focus:ring-violet-400/30 disabled:opacity-50"
        />
        <button type="submit" disabled={disabled || !draft.trim()} className={buttonClass('primary', 'h-[52px]')}>
          Send
        </button>
      </div>
    </form>
  )
}
