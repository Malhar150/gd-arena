import { useEffect, useState } from 'react'

/** Seconds left on a countdown that ticks once a second. Set it to a new number to start again. */
export function useCountdown(initialSeconds: number) {
  const [seconds, setSeconds] = useState(initialSeconds)

  useEffect(() => {
    if (seconds <= 0) return
    const timer = window.setTimeout(() => setSeconds(left => left - 1), 1000)
    return () => window.clearTimeout(timer)
  }, [seconds])

  return [seconds, setSeconds] as const
}
