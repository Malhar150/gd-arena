// Made-up statistics. Told to hedge its numbers and never invent precise ones, the model still put a fresh
// percentage in almost every line of the data guy's ("Roughly sixty percent of freshers..."). A student
// practising for a real GD might repeat one there, so a line that states a statistic is dropped, unless
// the student or the topic gave that number first. Pure code, no Deno APIs, so the unit tests run it directly.

import type { DirectorRequest, DirectorTurn } from '../_shared/gd-contract.ts'

const UNITS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen']
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety']
const FRACTIONS = ['half', 'third', 'quarter', 'fifth', 'tenth']

// Longest first, so "sixty" is tried before "six".
const WORD = `(?:${[...UNITS, ...TENS.filter(Boolean), 'hundred', 'thousand'].sort((a, b) => b.length - a.length).join('|')})\\b`
/** "40", "12.5", "15,000", "forty", "sixty-five", "forty thousand", "a hundred" (as "hundred"). */
const NUMBER = `(?:\\d+(?:[.,]\\d+)*|${WORD}(?:[\\s-]${WORD})*)`

/** The forms a made-up statistic takes. Plain counts ("two things", "5 minutes", "by 2030") are not in the list. */
const STATISTICS = [
  // Percentages: "40%", "forty percent", "sixty to seventy per cent".
  new RegExp(`\\b${NUMBER}\\s*(?:%|percent\\b|per\\s+cent\\b)`, 'gi'),
  // Shares of a group: "one in five", "3 out of 10", "two in every three".
  new RegExp(`\\b${NUMBER}\\s+(?:in|out\\s+of)\\s+(?:every\\s+)?${NUMBER}`, 'gi'),
  // Fractions of a group: "a third of", "two-thirds of", "roughly half".
  new RegExp(`\\b(?:a|one|two|three)[\\s-](?:third|quarter|fifth|tenth)s?\\s+of\\b`, 'gi'),
  /\b(?:about|around|roughly|nearly|almost|over|under|more\s+than|less\s+than|close\s+to)\s+half\b/gi,
  // Big counts: "2 crore jobs", "five lakh workers", "a million users".
  new RegExp(`\\b${NUMBER}\\s*(?:lakh|lac|crore|million|billion|trillion)s?\\b`, 'gi'),
  // Money: "₹15,000", "Rs 500", "40,000 rupees".
  new RegExp(`(?:₹|\\brs\\.?\\s*|\\binr\\s*)\\d[\\d,.]*|\\b${NUMBER}\\s+rupees\\b`, 'gi'),
]

function wordsToNumber(words: string): number {
  let value = 0
  for (const word of words.toLowerCase().split(/[\s-]+/)) {
    if (word === 'hundred') value = (value || 1) * 100
    else if (word === 'thousand') value = (value || 1) * 1000
    else if (TENS.includes(word)) value += TENS.indexOf(word) * 10
    else if (UNITS.includes(word)) value += UNITS.indexOf(word)
  }
  return value
}

/** Every number in a piece of text, as comparable tokens: "forty" and "40" are both "40"; "half" stays "half". */
function numbersIn(text: string): string[] {
  const tokens: string[] = []
  for (const [match] of text.matchAll(new RegExp(`\\b${NUMBER}`, 'gi'))) {
    tokens.push(String(/\d/.test(match) ? Number(match.replace(/,/g, '')) : wordsToNumber(match)))
  }
  for (const [match] of text.matchAll(new RegExp(`\\b(?:${FRACTIONS.join('|')})`, 'gi'))) tokens.push(match.toLowerCase())
  return tokens
}

/**
 * The first made-up statistic in a line, or null if it has none. `known` is what the student and the topic
 * said: a statistic whose numbers all appear there is the student's own, so the panel may argue with it.
 */
export function findMadeUpStat(line: string, known: string): string | null {
  const knownNumbers = new Set(numbersIn(known))
  for (const pattern of STATISTICS) {
    for (const [match] of line.matchAll(pattern)) {
      const numbers = numbersIn(match)
      // "I'm a hundred percent sure" is a figure of speech, not a statistic.
      if (/percent|per\s+cent|%/i.test(match) && numbers.every(n => n === '100')) continue
      if (numbers.length > 0 && numbers.every(n => knownNumbers.has(n))) continue
      return match.trim()
    }
  }
  return null
}

/** Splits the director's lines into the ones the panel may say and the ones dropped for a made-up statistic. */
export function dropMadeUpStats(turns: DirectorTurn[], request: DirectorRequest): { kept: DirectorTurn[]; dropped: DirectorTurn[] } {
  const known = [request.topic, ...request.transcript.filter(line => line.speaker === 'user').map(line => line.content)].join('\n')
  const kept: DirectorTurn[] = []
  const dropped: DirectorTurn[] = []
  for (const turn of turns) (findMadeUpStat(turn.message, known) ? dropped : kept).push(turn)
  return { kept, dropped }
}
