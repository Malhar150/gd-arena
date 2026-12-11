/** Centered spinner shown while we wait for the saved session. */
export function FullPageLoader() {
  return (
    <div className="grid min-h-screen place-items-center" role="status" aria-label="Loading">
      <span className="size-8 animate-spin rounded-full border-2 border-white/15 border-t-violet-400" />
    </div>
  )
}
