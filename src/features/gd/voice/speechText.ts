// Pure helpers for turning the browser's speech recognition results into a chat message.

/** One result from the browser: a stretch of speech, and whether the browser has settled on it. */
export interface RecognitionPiece {
  transcript: string
  isFinal: boolean
}

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** Join two bits of text with a single space, skipping empty ones. */
export function joinText(...parts: string[]): string {
  return squash(parts.filter(part => part.trim()).join(' '))
}

/**
 * Everything said so far in one recognition run: the settled words, and the browser's current
 * guess for the words still coming. Chrome on Android repeats earlier words in each new result
 * ("hello", "hello world"), so a result that starts with everything before it replaces it.
 */
export function joinResults(pieces: readonly RecognitionPiece[]): { final: string; interim: string } {
  let final = ''
  const interim: string[] = []
  for (const piece of pieces) {
    const text = squash(piece.transcript)
    if (!text) continue
    if (!piece.isFinal) interim.push(text)
    else if (final && text.toLowerCase().startsWith(final.toLowerCase())) final = text
    else final = joinText(final, text)
  }
  return { final, interim: joinText(...interim) }
}

/** Speech comes back in lower case with no full stop: make it read like a typed message. */
export function tidySpeech(text: string): string {
  const clean = squash(text).replace(/\bi\b/g, 'I')
  if (!clean) return ''
  const capital = clean.charAt(0).toUpperCase() + clean.slice(1)
  return /[.!?]$/.test(capital) ? capital : `${capital}.`
}
