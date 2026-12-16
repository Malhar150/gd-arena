import { buttonClass } from '../../../components/ui/button'

/** Turns the panel's voices on and off. The icon shows which. */
export function VoiceToggle({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={() => onChange(!on)}
      title={on ? 'Mute the panel' : "Hear the panel's voices"}
      className={buttonClass('ghost', 'shrink-0', 'compact')}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        className="h-4 w-4"
        fill="none"
        stroke="currentColor"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M11 5 6 9H3v6h3l5 4V5z" />
        {on ? (
          <>
            <path d="M15.5 8.5a5 5 0 0 1 0 7" />
            <path d="M18.5 5.5a9 9 0 0 1 0 13" />
          </>
        ) : (
          <>
            <path d="m22 9-6 6" />
            <path d="m16 9 6 6" />
          </>
        )}
      </svg>
      <span className="sr-only sm:not-sr-only">Voices</span>
    </button>
  )
}
