import { CHARACTERS, USER_STYLE, speakerName } from '../characters'
import type { Speaker } from '../contract'

interface AvatarProps {
  speaker: Speaker
  userName: string
  size?: 'sm' | 'md' | 'lg'
  /** Pulse the ring, e.g. while this person is typing. */
  active?: boolean
}

const SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
}

export function Avatar({ speaker, userName, size = 'md', active = false }: AvatarProps) {
  const colours = speaker === 'user' ? USER_STYLE.avatarClass : CHARACTERS[speaker].avatarClass
  const initial = speakerName(speaker, userName).charAt(0).toUpperCase()
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ${SIZES[size]} ${colours} ${
        active ? 'ring-2 motion-safe:animate-pulse' : ''
      }`}
    >
      {initial}
    </span>
  )
}
