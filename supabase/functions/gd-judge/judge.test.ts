import { describe, expect, it } from 'vitest'
import { buildJudgePrompt, buildJudgeSystemPrompt, excerpt, judgementSchema, parseJudgement, verifyQuote, withoutLabels } from './judge.ts'
import { computeMetrics, countFillers, countWords, type TranscriptMessage } from './metrics.ts'

let nextId = 100
let clock = Date.parse('2026-12-12T10:00:00Z')
function line(speaker: string, content: string, flags: TranscriptMessage['flags'] = {}, afterSeconds = 5): TranscriptMessage {
  clock += afterSeconds * 1000
  return { id: nextId++, speaker, content, flags, createdAt: new Date(clock).toISOString() }
}

function sampleGd(): TranscriptMessage[] {
  nextId = 100
  clock = Date.parse('2026-12-12T10:00:00Z')
  return [
    line('ananya', 'Good morning everyone. The topic is remote work. The floor is open.', {}, 0),
    line('user', 'Basically I think remote work helps productivity, because people save around two hours of commute every day.', {}, 12),
    line('vikram', 'See, that is a very rosy picture. Collaboration suffers badly.'),
    line('user', 'I disagree, B. Tools like shared documents make collaboration faster, not slower.'),
    line('vikram', 'Sorry to jump in, but juniors learn by watching seniors.', { interruptsUser: true }),
    line('ananya', 'Let us hear a conclusion. Please go ahead.', { invitesUser: true }),
    line('user', 'To conclude, a hybrid model with two office days gives us the best of both, you know.', { isConclusion: true }),
  ]
}

function reply(overrides: Record<string, unknown> = {}) {
  const score = (s: number) => ({ reason: 'Specific evidence from the GD.', score: s })
  return JSON.stringify({
    scores: { content: score(7), clarity: score(6), listening: score(7), leadership: score(5), interruptions: score(6) },
    bestMoment: { message: 'Y2', quote: 'Tools like shared documents make collaboration faster, not slower.', why: 'You countered with a concrete example.' },
    weakestMoment: { message: 'Y1', quote: 'Basically I think remote work helps productivity', why: 'You opened with a filler.' },
    missedChance: { message: 'P2', answer: '"Fair, B, but juniors can shadow seniors on calls too. Hybrid fixes that."' },
    tips: [
      { advice: 'Open with a clear stand when the moderator opens the floor.', example: '"I believe hybrid work is the best of both."' },
      { advice: 'Name the person you answer, as when B cut in on you.', example: 'Fair point, B, but…' },
      { advice: 'Summarise both sides before concluding.', example: 'To sum up, both sides agree on flexibility.' },
    ],
    verdict: 'A solid, well-argued performance.',
    overall: 62,
    ...overrides,
  })
}

describe('metrics', () => {
  it('counts words, turns, share, interruptions, invites, first speaker and conclusion', () => {
    const metrics = computeMetrics(sampleGd())
    expect(metrics.userTurns).toBe(3)
    expect(metrics.shareOfTurns).toBe(0.429)
    expect(metrics.userWords).toBe(countWords(sampleGd().filter(m => m.speaker === 'user').map(m => m.content).join(' ')))
    expect(metrics.shareOfWords).toBeGreaterThan(0.4)
    expect(metrics.shareOfWords).toBeLessThan(0.7)
    expect(metrics.timesInterrupted).toBe(1)
    expect(metrics.timesInvited).toBe(1)
    expect(metrics.spokeFirst).toBe(true)
    expect(metrics.summarised).toBe(true)
    expect(metrics.firstSpokeAfterSeconds).toBe(12)
    expect(metrics.fillers).toEqual({ basically: 1, 'you know': 1 })
    expect(metrics.fillerCount).toBe(2)
  })

  it('handles a GD where the user never spoke', () => {
    const silent = sampleGd().filter(m => m.speaker !== 'user')
    const metrics = computeMetrics(silent)
    expect(metrics.userWords).toBe(0)
    expect(metrics.userTurns).toBe(0)
    expect(metrics.averageWordsPerTurn).toBe(0)
    expect(metrics.spokeFirst).toBe(false)
    expect(metrics.firstSpokeAfterSeconds).toBeNull()
  })

  it('matches fillers as whole words only', () => {
    expect(countFillers(['An umbrella is factually useful', 'Um, uh, I mean, umm'])).toEqual({ um: 1, uh: 1, umm: 1, 'i mean': 1 })
    expect(countWords("It's a well-known fact: 70 percent!")).toBe(6)
  })
})

describe('parseJudgement', () => {
  const messages = sampleGd()

  it('accepts a good reply and maps message labels to ids', () => {
    const judgement = parseJudgement(reply(), messages, 'test-model')
    expect(judgement?.status).toBe('scored')
    expect(judgement?.best?.messageId).toBe(messages[3].id)
    expect(judgement?.weakest?.messageId).toBe(messages[1].id)
    expect(judgement?.tips).toHaveLength(3)
    expect(judgement?.tips[0]).toEqual({
      advice: 'Open with a clear stand when the moderator opens the floor.',
      example: 'I believe hybrid work is the best of both.',
    })
    expect(judgement?.model).toBe('test-model')
  })

  it('turns the missed chance into the real panel line and a clean model answer', () => {
    const judgement = parseJudgement(reply(), messages, 'm')
    expect(judgement?.missedChance).toEqual({
      messageId: messages[2].id,
      speaker: 'vikram',
      line: 'See, that is a very rosy picture. Collaboration suffers badly.',
      answer: 'Fair, B, but juniors can shadow seniors on calls too. Hybrid fixes that.',
    })
  })

  it('leaves out a missed chance that points at the candidate or at nothing, but keeps the judgement', () => {
    for (const label of ['Y1', 'P99', 'nonsense']) {
      const judgement = parseJudgement(reply({ missedChance: { message: label, answer: 'Something.' } }), messages, 'm')
      expect(judgement?.status).toBe('scored')
      expect(judgement?.missedChance).toBeUndefined()
    }
  })

  it('keeps the overall score within 10 points of the category average', () => {
    // Category average 6.2, so the overall must land between 52 and 72.
    expect(parseJudgement(reply({ overall: 95 }), messages, 'm')?.overall).toBe(72)
    expect(parseJudgement(reply({ overall: 10 }), messages, 'm')?.overall).toBe(52)
    expect(parseJudgement(reply({ overall: 64 }), messages, 'm')?.overall).toBe(64)
  })

  it('clamps out-of-range category scores', () => {
    const judgement = parseJudgement(
      reply({ scores: { content: { reason: 'r', score: 14 }, clarity: { reason: 'r', score: 0 }, listening: { reason: 'r', score: 6.6 }, leadership: { reason: 'r', score: 5 }, interruptions: { reason: 'r', score: 5 } } }),
      messages,
      'm',
    )
    expect(judgement?.scores.content.score).toBe(10)
    expect(judgement?.scores.clarity.score).toBe(1)
    expect(judgement?.scores.listening.score).toBe(7)
  })

  it('rejects replies that are not usable, so the judge is asked again', () => {
    expect(parseJudgement('not json', messages, 'm')).toBeNull()
    expect(parseJudgement(reply({ tips: ['only one'] }), messages, 'm')).toBeNull()
    expect(parseJudgement(reply({ scores: { content: { reason: 'r', score: 5 } } }), messages, 'm')).toBeNull()
    expect(parseJudgement(reply({ bestMoment: { message: 'Y9', quote: 'never said this at all', why: 'x' } }), messages, 'm')).toBeNull()
  })

  it('finds the right message when the label is wrong but the quote is real', () => {
    const judgement = parseJudgement(
      reply({ bestMoment: { message: 'Y7', quote: 'a hybrid model with two office days', why: 'Balanced.' } }),
      messages,
      'm',
    )
    expect(judgement?.best.messageId).toBe(messages[6].id)
    expect(judgement?.best.quote).toBe('a hybrid model with two office days')
  })

  it('accepts a reply wrapped in a code fence', () => {
    expect(parseJudgement('```json\n' + reply() + '\n```', messages, 'm')?.status).toBe('scored')
  })
})

describe('withoutLabels', () => {
  const messages = sampleGd()
  const labels = new Map([
    ['Y1', messages[1]],
    ['P2', messages[2]],
  ])

  it('never shows the internal labels the judge uses', () => {
    expect(withoutLabels('You opened well (Y1) and stayed calm.', labels)).toBe('You opened well and stayed calm.')
    expect(withoutLabels('When B pushed back in P2, you went quiet.', labels)).toBe(
      'When B pushed back in B\'s line “See, that is a very rosy…”, you went quiet.',
    )
    expect(withoutLabels('Your point in Y1 lacked an example.', labels)).toBe(
      'Your point in your message “Basically I think remote work helps…” lacked an example.',
    )
    expect(withoutLabels('Nothing to change here, even Y2K or P99.', labels)).toBe('Nothing to change here, even Y2K or P99.')
  })

  it('cleans every comment in a parsed judgement', () => {
    const judgement = parseJudgement(reply({ verdict: 'Strong start in Y1 (Y2), weaker later.' }), messages, 'm')
    expect(judgement?.verdict).toBe('Strong start in your message “Basically I think remote work helps…”, weaker later.')
  })
})

describe('a brief GD (under 20 words)', () => {
  const brief = [
    line('ananya', 'Good morning everyone. The topic is remote work. The floor is open.', {}, 0),
    line('user', 'yes go on', {}, 8),
    line('vikram', 'Office work builds culture. Riya, where do you stand?', { invitesUser: true }),
  ]

  it('is still scored, with every score capped low and no quoted moments', () => {
    const generous = reply({ overall: 70, bestMoment: undefined, weakestMoment: undefined })
    const judgement = parseJudgement(generous, brief, 'm', true)
    expect(judgement?.status).toBe('scored')
    expect(Object.values(judgement!.scores).every(s => s.score <= 3)).toBe(true)
    expect(judgement?.overall).toBeLessThanOrEqual(20)
    expect(judgement?.best).toBeUndefined()
    expect(judgement?.missedChance?.speaker).toBe('vikram')
  })

  it('asks for no moments, and tells the judge why', () => {
    expect(judgementSchema(true).required).not.toContain('bestMoment')
    expect(judgementSchema(true).required).toContain('missedChance')
    expect(judgementSchema(false).required).toEqual(
      expect.arrayContaining(['scores', 'bestMoment', 'weakestMoment', 'missedChance', 'tips', 'verdict', 'overall']),
    )
    const system = buildJudgeSystemPrompt('Riya', computeMetrics(brief))
    expect(system).toContain('Riya said only 3 words')
    expect(system).not.toContain('bestMoment and weakestMoment')
    expect(buildJudgeSystemPrompt('Riya', computeMetrics(sampleGd()))).toContain('bestMoment and weakestMoment')
  })
})

describe('tips', () => {
  it('keeps a tip without an example, and a plain-text tip, instead of throwing the judgement away', () => {
    const judgement = parseJudgement(
      reply({ tips: [{ advice: 'Answer B with a reason.' }, 'Open earlier.', { advice: 'Conclude.', example: "'Overall, hybrid wins.'" }] }),
      sampleGd(),
      'm',
    )
    expect(judgement?.tips).toEqual([
      { advice: 'Answer B with a reason.' },
      { advice: 'Open earlier.' },
      { advice: 'Conclude.', example: 'Overall, hybrid wins.' },
    ])
  })

  it('removes labels from the advice and the example line', () => {
    const judgement = parseJudgement(reply({ tips: [{ advice: 'Reply to P2 directly.', example: 'As I said in Y1, it helps.' }, 'b', 'c'] }), sampleGd(), 'm')
    const [first] = judgement!.tips
    expect(JSON.stringify(first)).not.toMatch(/\b[YP]\d\b/)
  })

  it('asks for every tip as advice plus an example line', () => {
    const tips = judgementSchema(false).properties.tips as { items: { required: string[] } }
    expect(tips.items.required).toEqual(['advice', 'example'])
  })
})

describe('verifyQuote', () => {
  const content = "I disagree, B. Tools like shared documents make collaboration faster, not slower."

  it('returns the exact words when the model quoted correctly, even with curly quotes or ellipses', () => {
    expect(verifyQuote('“Tools like shared documents make collaboration faster”', content)).toBe(
      'Tools like shared documents make collaboration faster',
    )
    expect(verifyQuote('...tools like shared documents...', content)).toBe('Tools like shared documents')
  })

  it('never shows a paraphrase as something the user said', () => {
    expect(verifyQuote('Shared docs make teamwork quicker', content)).toBe(content)
  })

  it('shortens long messages at a sentence end', () => {
    const long = `${'This is a fairly long opening sentence with plenty of words in it to fill space.'} ${'word '.repeat(60)}`
    const cut = excerpt(long)
    expect(cut).toBe('This is a fairly long opening sentence with plenty of words in it to fill space.')
  })
})

describe('buildJudgePrompt', () => {
  it('labels every line (Y for the candidate, P for the panel) and includes the measured numbers', () => {
    const messages = sampleGd()
    const prompt = buildJudgePrompt({
      topic: 'Remote work is here to stay',
      difficulty: 'medium',
      durationMinutes: 5,
      endedEarly: false,
      userName: 'Riya',
      messages,
      metrics: computeMetrics(messages),
    })
    expect(prompt).toContain('[Y1] Riya: Basically')
    expect(prompt).toContain('[Y3] Riya (conclusion): To conclude')
    expect(prompt).toContain('[P1] A: Good morning')
    expect(prompt).toContain('[P3] B (cut in on the candidate): Sorry')
    expect(prompt).not.toContain('[Y4]')
    expect(prompt).toContain('Filler words: 2')
    expect(prompt).toContain('Share of turns: 43% (3 of 7 messages)')
  })

  it('marks spoken messages, and the instructions say to forgive speech-to-text slips', () => {
    const messages = [
      line('ananya', 'Good morning, everyone. The floor is open.'),
      line('user', 'phones help students take notes', { spoken: true }),
      line('user', 'To conclude, phones should stay but with rules.', { isConclusion: true, spoken: true }),
    ]
    const prompt = buildJudgePrompt({
      topic: 'Phones in class',
      difficulty: 'easy',
      durationMinutes: 5,
      endedEarly: false,
      userName: 'Riya',
      messages,
      metrics: computeMetrics(messages),
    })
    expect(prompt).toContain('[Y1] Riya (spoken): phones help')
    expect(prompt).toContain('[Y2] Riya (conclusion, spoken): To conclude')
    expect(buildJudgeSystemPrompt('Riya', computeMetrics(messages))).toContain('obviously misheard')
  })
})
