// Shared button styles, usable on <button> and on router <Link> elements alike.

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'

type ButtonSize = 'md' | 'lg' | 'compact'

const base =
  'inline-flex items-center justify-center gap-2 font-semibold ' +
  'transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400 ' +
  'disabled:cursor-not-allowed disabled:opacity-50'

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-violet-500 text-white hover:bg-violet-400',
  secondary: 'border border-white/15 bg-white/5 text-zinc-100 hover:bg-white/10',
  ghost: 'text-zinc-300 hover:bg-white/5 hover:text-white',
  danger: 'bg-rose-500 text-white hover:bg-rose-400',
}

const sizes: Record<ButtonSize, string> = {
  md: 'rounded-xl px-5 py-2.5 text-sm',
  lg: 'rounded-xl px-7 py-3 text-base',
  /** Small on phones, normal from the sm breakpoint up. */
  compact: 'rounded-lg px-3 py-2 text-xs sm:rounded-xl sm:px-5 sm:py-2.5 sm:text-sm',
}

export function buttonClass(variant: ButtonVariant = 'primary', extra = '', size: ButtonSize = 'md'): string {
  return [base, sizes[size], variants[variant], extra].filter(Boolean).join(' ')
}
