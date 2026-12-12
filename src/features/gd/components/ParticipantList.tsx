import { PANEL } from '../characters'
import type { AiSpeaker } from '../contract'
import { Avatar } from './Avatar'

interface ParticipantListProps {
  userName: string
  typingSpeaker: AiSpeaker | null
  /** How many lines each person has spoken, shown as a small count. */
  counts: Record<string, number>
}

/** Who is in the room: a column on desktop, a scrolling row on small screens. */
export function ParticipantList({ userName, typingSpeaker, counts }: ParticipantListProps) {
  return (
    <ul aria-label="Participants" className="flex gap-2 overflow-x-auto pb-1 lg:flex-col lg:overflow-visible lg:pb-0">
      {PANEL.map(character => {
        const typing = typingSpeaker === character.id
        return (
          <li
            key={character.id}
            className={`flex min-w-max items-center gap-2 rounded-xl border px-2 py-1.5 transition-colors lg:min-w-0 lg:gap-3 lg:px-3 lg:py-2 ${
              typing ? 'border-white/20 bg-white/10' : 'border-white/5 bg-white/[0.03]'
            }`}
          >
            <Avatar speaker={character.id} userName={userName} active={typing} size="sm" />
            <div className="min-w-0">
              <p className={`text-sm font-semibold ${character.nameClass}`}>{character.name}</p>
              <p className="hidden truncate text-xs text-zinc-500 lg:block">{typing ? 'typing…' : character.role}</p>
            </div>
            <span className="ml-auto hidden text-xs tabular-nums text-zinc-600 lg:inline" title="Lines spoken">
              {counts[character.id] ?? 0}
            </span>
          </li>
        )
      })}
      <li className="flex min-w-max items-center gap-2 rounded-xl border border-violet-400/20 bg-violet-500/5 px-2 py-1.5 lg:min-w-0 lg:gap-3 lg:px-3 lg:py-2">
        <Avatar speaker="user" userName={userName} size="sm" />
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
