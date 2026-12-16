import { PANEL } from '../characters'
import type { AiSpeaker } from '../contract'
import { Avatar } from './Avatar'

interface ParticipantListProps {
  userName: string
  typingSpeaker: AiSpeaker | null
  /** Who is being read aloud right now (voices on). */
  speakingSpeaker?: AiSpeaker | null
  /** With voices on, the panel is "about to speak" rather than "typing". */
  voicesOn?: boolean
  /** How many lines each person has spoken, shown as a small count. */
  counts: Record<string, number>
}

/** Who is in the room: a column on desktop, a scrolling row on small screens. */
export function ParticipantList({ userName, typingSpeaker, speakingSpeaker = null, voicesOn = false, counts }: ParticipantListProps) {
  return (
    <ul aria-label="Participants" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
      {PANEL.map(character => {
        const speaking = speakingSpeaker === character.id
        const typing = typingSpeaker === character.id
        const active = speaking || typing
        const status = speaking ? 'speaking…' : typing ? (voicesOn ? 'about to speak…' : 'typing…') : character.role
        return (
          <li
            key={character.id}
            className={`flex min-w-max items-center gap-2 rounded-xl border px-2 py-1.5 transition-colors lg:min-w-0 lg:gap-3 lg:px-3 lg:py-2 ${
              active ? 'border-white/20 bg-white/10' : 'border-white/5 bg-white/[0.03]'
            }`}
          >
            <Avatar speaker={character.id} active={active} size="sm" />
            <div className="min-w-0">
              <p className={`text-sm font-semibold ${character.nameClass}`}>{character.name}</p>
              <p className={`hidden truncate text-xs lg:block ${speaking ? 'text-zinc-300' : 'text-zinc-500'}`}>{status}</p>
            </div>
            <span className="ml-auto hidden text-xs tabular-nums text-zinc-600 lg:inline" title="Lines spoken">
              {counts[character.id] ?? 0}
            </span>
          </li>
        )
      })}
      <li className="flex min-w-max items-center gap-2 rounded-xl border border-violet-400/20 bg-violet-500/5 px-2 py-1.5 lg:min-w-0 lg:gap-3 lg:px-3 lg:py-2">
        <Avatar speaker="user" size="sm" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-violet-300">{userName}</p>
          <p className="hidden text-xs text-zinc-500 lg:block">You</p>
        </div>
        <span className="ml-auto hidden text-xs tabular-nums text-zinc-600 lg:inline" title="Lines spoken">
          {counts.user ?? 0}
        </span>
      </li>
    </ul>
  )
}
