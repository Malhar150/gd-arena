// Words and colours for scores, so every part of the scorecard describes a number the same way.

export interface Band {
  label: string
  /** Text colour for the band's label and big number. */
  textClass: string
  /** Stroke colour for the score ring. */
  strokeClass: string
}

/** Overall score (0-100) → band. */
export function overallBand(score: number): Band {
  if (score >= 85) return { label: 'Outstanding', textClass: 'text-emerald-300', strokeClass: 'stroke-emerald-400' }
  if (score >= 70) return { label: 'Strong', textClass: 'text-emerald-300', strokeClass: 'stroke-emerald-400' }
  if (score >= 55) return { label: 'Solid', textClass: 'text-violet-300', strokeClass: 'stroke-violet-400' }
  if (score >= 40) return { label: 'Developing', textClass: 'text-amber-300', strokeClass: 'stroke-amber-400' }
  return { label: 'Needs work', textClass: 'text-rose-300', strokeClass: 'stroke-rose-400' }
}

/** Category score (1-10) → bar colour. */
export function categoryBarClass(score: number): string {
  if (score >= 8) return 'bg-emerald-400'
  if (score >= 6) return 'bg-violet-400'
  if (score >= 4) return 'bg-amber-400'
  return 'bg-rose-400'
}
