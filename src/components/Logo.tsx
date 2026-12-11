import { Link } from 'react-router'

/** "GD Arena" wordmark that links home. */
export function Logo({ to = '/' }: { to?: string }) {
  return (
    <Link to={to} className="flex items-center gap-2 text-lg font-bold tracking-tight text-white">
      <span className="grid size-8 place-items-center rounded-lg bg-violet-500 text-sm" aria-hidden="true">
        GD
      </span>
      GD Arena
    </Link>
  )
}
