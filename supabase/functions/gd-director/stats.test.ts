import { describe, expect, it } from 'vitest'
import type { DirectorRequest, DirectorTurn } from '../_shared/gd-contract.ts'
import { dropMadeUpStats, findMadeUpStat } from './stats.ts'

describe('findMadeUpStat', () => {
  it('catches the statistics the panel actually invented in test GDs', () => {
    const lines = [
      "Fair, but roughly sixty to seventy percent of these workers lack basic social security, so we can't just ignore the downsides.",
      'Roughly forty percent of urban gig workers surveyed recently actually want flexibility over fixed benefits.',
      'Two things here, B. Roughly seventy percent of our rural schools still lack basic computer labs.',
      'About roughly ten percent of rural schools received tablet grants last year, but usage rates are under forty percent.',
      'Roughly sixty percent of freshers in startups report having zero formal training anyway.',
    ]
    for (const line of lines) expect(findMadeUpStat(line, '')).not.toBeNull()
  })

  it('catches other common forms', () => {
    expect(findMadeUpStat('Around 12.5% of graduates are employable.', '')).toBe('12.5%')
    expect(findMadeUpStat('Nearly 40 per cent drop out.', '')).toBe('40 per cent')
    expect(findMadeUpStat('One in five graduates is unemployable.', '')).toBe('One in five')
    expect(findMadeUpStat('3 out of 10 startups fail.', '')).toBe('3 out of 10')
    expect(findMadeUpStat('A third of our schools have no lab.', '')).toBe('A third of')
    expect(findMadeUpStat('Two-thirds of farmers own under two acres.', '')).toBe('Two-thirds of')
    expect(findMadeUpStat('Nearly half of all freshers quit.', '')).toBe('Nearly half')
    expect(findMadeUpStat('The scheme created 2 crore jobs.', '')).toBe('2 crore')
    expect(findMadeUpStat('About five lakh workers signed up.', '')).toBe('five lakh')
    expect(findMadeUpStat('A rider makes ₹15,000 a month.', '')).toBe('₹15,000')
    expect(findMadeUpStat('That costs forty thousand rupees.', '')).toBe('forty thousand rupees')
  })

  it('leaves ordinary speech alone', () => {
    const lines = [
      'Two things here: cost and access.',
      'We have 5 minutes, so let us keep moving.',
      'Nobody wants to be stuck in a 9-to-5 forever.',
      'By 2030 every school should have a lab.',
      'Delivery apps gave lakhs of people their first steady income.',
      "That's a one in a million chance.",
      'Half the time these schemes never reach villages.',
      "I'm a hundred percent against making it compulsory.",
      'Riya made three good points, but the second one needs evidence.',
      'A-grade colleges already teach coding.',
    ]
    for (const line of lines) expect(findMadeUpStat(line, '')).toBeNull()
  })

  it("allows a number the student or the topic gave, but not a different one", () => {
    const known = 'About 40% of graduates are not job ready.'
    expect(findMadeUpStat("Riya's forty percent figure needs a source.", known)).toBeNull()
    expect(findMadeUpStat('Even if 40 percent are not ready, training fixes that.', known)).toBeNull()
    expect(findMadeUpStat('Actually it is closer to sixty percent.', known)).toBe('sixty percent')
  })
})

describe('dropMadeUpStats', () => {
  const turn = (speaker: DirectorTurn['speaker'], message: string): DirectorTurn => ({ speaker, message, interruptsUser: false, invitesUser: false })
  const request = (overrides: Partial<DirectorRequest> = {}): DirectorRequest => ({
    topic: 'Should India aim for 10% growth?',
    difficulty: 'medium',
    durationMinutes: 5,
    userName: 'Riya',
    secondsLeft: 200,
    reason: 'continue',
    timeCheck: 'none',
    transcript: [
      { speaker: 'ananya', content: 'Welcome everyone.' },
      { speaker: 'vikram', content: 'Only 3 out of 10 jobs are formal.' },
      { speaker: 'user', content: 'Two lakh startups is a big base to build on.' },
    ],
    turnCounts: { ananya: 1, vikram: 1, arjun: 0, meera: 0, kabir: 0, user: 1 },
    userSilentTurns: 0,
    inviteUser: false,
    userTypingSeconds: 0,
    maxTurns: 3,
    ...overrides,
  })

  it('drops lines with made-up statistics and keeps the rest in order', () => {
    const turns = [
      turn('arjun', 'Roughly sixty percent of startups fail.'),
      turn('vikram', 'Riya, ambition is fine, but where does the money come from?'),
      turn('meera', 'Growth without jobs helps nobody.'),
    ]
    const { kept, dropped } = dropMadeUpStats(turns, request())
    expect(kept.map(t => t.speaker)).toEqual(['vikram', 'meera'])
    expect(dropped.map(t => t.speaker)).toEqual(['arjun'])
  })

  it("trusts numbers from the topic and the student, but not from another panellist's earlier line", () => {
    const turns = [
      turn('arjun', 'Ten percent growth needs reforms first.'),
      turn('vikram', "Riya's two lakh startups mostly never scale."),
      turn('kabir', 'Like B said, 3 out of 10 jobs are formal.'),
    ]
    const { kept, dropped } = dropMadeUpStats(turns, request())
    expect(kept.map(t => t.speaker)).toEqual(['arjun', 'vikram'])
    expect(dropped.map(t => t.speaker)).toEqual(['kabir'])
  })
})
