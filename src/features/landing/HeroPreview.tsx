import { motion, useReducedMotion } from 'motion/react'
import { CHARACTERS } from '../gd/characters'
import { Avatar } from '../gd/components/Avatar'
import type { Speaker } from '../gd/contract'

interface PreviewLine {
  speaker: Speaker
  text: string
  cutIn?: boolean
}

// A made-up moment from a GD, to show what the room feels like before anyone signs up.
const LINES: PreviewLine[] = [
  { speaker: 'ananya', text: 'The floor is open. Who would like to start?' },
  { speaker: 'user', text: "I'll start. Coding teaches structured thinking, so a basic version should be compulsory." },
  { speaker: 'vikram', text: "Sorry to jump in, but most government schools can't even keep a computer lab running.", cutIn: true },
  { speaker: 'meera', text: 'Then teach the logic on paper first. No lab needed.' },
]

/** The hero's picture: a few lines of a GD appearing one after another, as they do in the real room. */
export function HeroPreview() {
  const reduceMotion = useReducedMotion()
  const appear = (index: number) =>
    reduceMotion
      ? {}
      : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.8 + index * 0.9, duration: 0.4 } }

  return (
    <figure className="w-full max-w-md rounded-3xl border border-white/10 bg-zinc-950/70 p-5 text-left shadow-2xl shadow-violet-950/40 backdrop-blur">
      <figcaption className="flex items-center justify-between gap-3 border-b border-white/10 pb-3">
        <span className="truncate text-sm font-medium text-white">Should coding be compulsory in schools?</span>
        <span className="shrink-0 rounded-full bg-white/10 px-2.5 py-1 text-xs text-zinc-300 tabular-nums">3:42 left</span>
      </figcaption>

      <ul className="mt-4 grid gap-3.5">
        {LINES.map((line, index) => (
          <motion.li key={index} className="flex gap-3" {...appear(index)}>
            <Avatar speaker={line.speaker} userName="You" size="sm" />
            <div className="min-w-0">
              <p className="text-xs">
                <span className={line.speaker === 'user' ? 'font-semibold text-white' : `font-semibold ${CHARACTERS[line.speaker].nameClass}`}>
                  {line.speaker === 'user' ? 'You' : CHARACTERS[line.speaker].name}
                </span>
                {line.cutIn && <span className="ml-2 rounded-full bg-rose-500/15 px-2 py-0.5 text-rose-200">cut in</span>}
              </p>
              <p className="mt-0.5 text-sm leading-relaxed text-zinc-200">{line.text}</p>
            </div>
          </motion.li>
        ))}
        <motion.li className="flex items-center gap-3 text-xs text-zinc-500" {...appear(LINES.length)}>
          <Avatar speaker="arjun" userName="You" size="sm" active />
          Arjun is typing…
        </motion.li>
      </ul>
    </figure>
  )
}
