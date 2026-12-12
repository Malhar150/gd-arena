import { Link } from 'react-router'

/** "GD Arena" wordmark that links home. `compact` shows only the badge on small screens. */
export function Logo({ to = '/', compact = false }: { to?: string; compact?: boolean }) {
  return (
    <Link to={to} aria-label="GD Arena" className="flex shrink-0 items-center gap-2 text-lg font-bold tracking-tight text-white">
      <span className="grid size-8 place-items-center rounded-lg bg-violet-500 text-sm" aria-hidden="true">
        GD
      </span>
      <span className={compact ? 'hidden sm:inline' : undefined}>GD Arena</span>
    </Link>
  )
}
