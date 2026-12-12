// A canned panel for local development and UI tests (VITE_MOCK_DIRECTOR=true): no network,
// no Gemini quota. It goes through the server's real rules, so the room behaves as it would live.

import { applyDirectorRules } from '../../../supabase/functions/gd-director/turns.ts'
import type { AiSpeaker, DirectorRequest, DirectorResponse, DirectorTurn } from './contract'

const LINES: Record<Exclude<AiSpeaker, 'ananya'>, string[]> = {
  vikram: [
    'See, I will be blunt. The popular view here is simply wrong, and nobody has given real evidence yet.',
    "Sorry, but that argument doesn't hold up. Who actually pays the cost of it?",
    "Let's not sugar-coat it. Execution matters more than good intentions.",
  ],
  arjun: [
    'Two things here. Roughly half the people affected would see a benefit, so it is not black and white.',
    'If we look at the broad trend over around ten years, the direction is fairly clear.',
    "Let's separate the data from the opinions before we decide.",
  ],
  meera: ['Maybe the real question is who gets left out of this conversation.'],
  kabir: [
    "This reminds me of my cousin's startup in Pune, they tried something similar and, honestly, what a story.",
    'Speaking of which, did anyone watch the match yesterday? Same energy as this debate!',
  ],
}

let counter = 0

function nextLine(speaker: Exclude<AiSpeaker, 'ananya'>): string {
  const lines = LINES[speaker]
  return lines[counter++ % lines.length]
}

function turn(speaker: AiSpeaker, message: string, extra: Partial<DirectorTurn> = {}): DirectorTurn {
  return { speaker, message, interruptsUser: false, invitesUser: false, ...extra }
}

export async function mockDirector(request: DirectorRequest): Promise<DirectorResponse> {
  await new Promise(resolve => setTimeout(resolve, 400))
  const user = request.userName

  let turns: DirectorTurn[]
  switch (request.reason) {
    case 'user_spoke':
      turns = [turn('vikram', `${user}, I hear you, but I'm not convinced. What's your evidence?`, { invitesUser: true })]
      break
    case 'user_typing':
      turns = [turn('vikram', `Sorry ${user}, let me jump in here before we lose the thread.`), turn('arjun', nextLine('arjun'))]
      break
    case 'conclusions':
      turns = [turn('arjun', 'To conclude, the evidence points to a balanced middle path.'), turn('vikram', 'My conclusion stays the same: execution beats intention.')]
      break
    default: {
      const third = counter % 3 === 0 ? 'meera' : 'kabir'
      turns = [turn('vikram', nextLine('vikram')), turn('arjun', nextLine('arjun')), turn(third, nextLine(third))]
    }
  }
  return { status: 'ok', source: 'llm', turns: applyDirectorRules(turns, request) }
}
