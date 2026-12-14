import { CHARACTERS, USER_STYLE } from '../characters'
import type { Speaker } from '../contract'

interface AvatarProps {
  speaker: Speaker
  size?: 'sm' | 'md' | 'lg'
  /** Pulse the ring, e.g. while this person is typing. */
  active?: boolean
}

const SIZES = {
  sm: 'h-8 w-8 text-xs',
  md: 'h-10 w-10 text-sm',
  lg: 'h-12 w-12 text-base',
}

export function Avatar({ speaker, size = 'md', active = false }: AvatarProps) {
  const colours = speaker === 'user' ? USER_STYLE.avatarClass : CHARACTERS[speaker].avatarClass
  // Panellists are letters (A-E), so the user's own initial could clash with one: their circle says "You".
  const label = speaker === 'user' ? 'You' : CHARACTERS[speaker].name.charAt(0).toUpperCase()
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold ring-1 ${SIZES[size]} ${colours} ${
        active ? 'ring-2 motion-safe:animate-pulse' : ''
      }`}
    >
      {label}
    </span>
  )
}
