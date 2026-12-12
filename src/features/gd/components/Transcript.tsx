import { useEffect, useRef, type ReactNode } from 'react'
import { CHARACTERS, USER_STYLE, speakerName } from '../characters'
import type { AiSpeaker } from '../contract'
import type { ChatMessage } from '../engine/types'
import { Avatar } from './Avatar'

interface TranscriptProps {
  messages: readonly ChatMessage[]
  userName: string
  typingSpeaker?: AiSpeaker | null
  /** Keep scrolled to the newest line (live room). Off for reading a finished GD from the top. */
  followLatest?: boolean
}

function Badge({ children, tone }: { children: ReactNode; tone: 'red' | 'violet' | 'zinc' }) {
  const tones = {
    red: 'bg-rose-500/15 text-rose-300 ring-rose-400/30',
    violet: 'bg-violet-500/15 text-violet-200 ring-violet-400/30',
    zinc: 'bg-white/5 text-zinc-400 ring-white/10',
  }
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${tones[tone]}`}>{children}</span>
}

function MessageRow({ message, userName }: { message: ChatMessage; userName: string }) {
  const isUser = message.speaker === 'user'
  const name = speakerName(message.speaker, userName)
  const nameClass = isUser ? USER_STYLE.nameClass : CHARACTERS[message.speaker as AiSpeaker].nameClass

  return (
    <li className={`flex gap-3 ${isUser ? 'flex-row-reverse text-right' : ''}`}>
      <Avatar speaker={message.speaker} userName={userName} size="sm" />
      <div className={`max-w-[85%] sm:max-w-[75%] ${isUser ? 'items-end' : ''} flex flex-col`}>
        <div className={`flex flex-wrap items-center gap-2 ${isUser ? 'justify-end' : ''}`}>
          <span className={`text-sm font-semibold ${nameClass}`}>{isUser ? 'You' : name}</span>
          {message.flags.interruptsUser && <Badge tone="red">{name} cut in</Badge>}
          {message.flags.invitesUser && <Badge tone="violet">asked you</Badge>}
          {message.flags.isConclusion && <Badge tone="zinc">your conclusion</Badge>}
        </div>
        <p
          className={`mt-1 whitespace-pre-wrap break-words rounded-2xl px-4 py-2.5 text-left text-[15px] leading-relaxed ${
            isUser ? 'rounded-tr-sm bg-violet-500/90 text-white' : 'rounded-tl-sm bg-white/[0.06] text-zinc-100'
          }`}
        >
          {message.content}
        </p>
      </div>
    </li>
  )
}

function TypingIndicator({ speaker, userName }: { speaker: AiSpeaker; userName: string }) {
  return (
    <li className="flex items-center gap-3" aria-live="polite">
      <Avatar speaker={speaker} userName={userName} size="sm" active />
      <span className="text-sm text-zinc-400">
        <span className={CHARACTERS[speaker].nameClass}>{CHARACTERS[speaker].name}</span> is typing
        <span className="ml-1 inline-flex gap-0.5 align-middle" aria-hidden="true">
          {[0, 150, 300].map(delay => (
            <span
              key={delay}
              className="h-1.5 w-1.5 rounded-full bg-zinc-400 motion-safe:animate-bounce"
              style={{ animationDelay: `${delay}ms` }}
            />
          ))}
        </span>
      </span>
    </li>
  )
}

/** The chat log. Keeps itself scrolled to the newest line unless the user has scrolled up to read. */
export function Transcript({ messages, userName, typingSpeaker = null, followLatest = true }: TranscriptProps) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(followLatest)

  useEffect(() => {
    const el = scrollRef.current
    if (el && stickToBottom.current) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' })
  }, [messages.length, typingSpeaker])

  return (
    <div
      ref={scrollRef}
      onScroll={event => {
        if (!followLatest) return
        const el = event.currentTarget
        stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80
      }}
      className="min-h-0 flex-1 overflow-y-auto px-4 py-6 sm:px-6"
    >
      <ol aria-label="Discussion transcript" aria-live="polite" className="mx-auto flex max-w-3xl flex-col gap-5">
        {messages.map(message => (
          <MessageRow key={message.id} message={message} userName={userName} />
        ))}
        {typingSpeaker && <TypingIndicator speaker={typingSpeaker} userName={userName} />}
      </ol>
    </div>
  )
}
