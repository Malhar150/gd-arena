import { Link } from 'react-router'
import { Logo } from '../components/Logo'
import Aurora from '../components/reactbits/Aurora'
import BlurText from '../components/reactbits/BlurText'
import SpotlightCard from '../components/reactbits/SpotlightCard'
import { buttonClass } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'
import { CHARACTERS } from '../features/gd/characters'
import { Avatar } from '../features/gd/components/Avatar'
import { AI_SPEAKERS } from '../features/gd/contract'
import { HeroPreview } from '../features/landing/HeroPreview'
import { SampleScorecard } from '../features/landing/SampleScorecard'

const HEADLINE = 'Win the group discussion before you walk in.'

const STEPS = [
  {
    title: 'Pick a topic',
    text: 'Choose from 33 placement-style topics or write your own. Then pick 5, 10 or 15 minutes and Easy, Medium or Hard.',
  },
  {
    title: 'Hold your ground',
    text: 'Type your points while the panel argues back. Vikram cuts in if you take too long, and Ananya calls on you if you go quiet.',
  },
  {
    title: 'Get an honest scorecard',
    text: 'Scores for content, clarity, listening, leadership and handling interruptions, with your own words quoted and three tips for next time.',
  },
]

/** The public front page: what GD Arena is, who you will be up against and what you get out of it. */
export function LandingPage() {
  const { user } = useAuth()
  const startLink = user ? '/app/gd/new' : '/signup'

  return (
    <div className="relative min-h-screen overflow-hidden">
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[44rem] opacity-70">
        <Aurora colorStops={['#4f46e5', '#a855f7', '#06b6d4']} amplitude={1.1} blend={0.55} speed={0.6} />
      </div>

      <header className="relative z-10 mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <Logo />
        <nav className="flex items-center gap-2">
          {user ? (
            <Link to="/app" className={buttonClass('primary')}>
              Open dashboard
            </Link>
          ) : (
            <>
              <Link to="/login" className={buttonClass('ghost')}>
                Log in
              </Link>
              <Link to="/signup" className={buttonClass('primary')}>
                Sign up
              </Link>
            </>
          )}
        </nav>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-14 px-6 pt-16 pb-24 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:pt-24">
          <div className="text-center lg:text-left">
            <p className="mb-6 inline-block rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-xs font-medium tracking-wide text-zinc-300 uppercase">
              Placement GD practice · 5 AI panellists
            </p>

            {/* Screen readers get a plain heading; the animated copy is decorative. */}
            <h1 className="sr-only">{HEADLINE}</h1>
            <div aria-hidden="true">
              <BlurText
                text={HEADLINE}
                delay={120}
                animateBy="words"
                direction="top"
                trigger="load"
                className="justify-center text-5xl leading-tight font-extrabold tracking-tight text-white md:text-6xl lg:justify-start"
              />
            </div>

            <p className="mx-auto mt-6 max-w-xl text-lg text-zinc-300 lg:mx-0">
              Argue against a moderator, a challenger, a data guy, a quiet thinker and someone who keeps going off topic.
              Then get an honest scorecard that quotes what you actually said.
            </p>

            <div className="mt-10 flex flex-wrap justify-center gap-3 lg:justify-start">
              <Link to={startLink} className={buttonClass('primary', '', 'lg')}>
                Start practising
              </Link>
              {!user && (
                <Link to="/login" className={buttonClass('secondary', '', 'lg')}>
                  I have an account
                </Link>
              )}
            </div>
            <p className="mt-4 text-sm text-zinc-400">Free · Text-based · Takes 5 to 15 minutes</p>
          </div>

          <div className="flex justify-center lg:justify-end">
            <HeroPreview />
          </div>
        </section>

        {/* The panel */}
        <section aria-labelledby="panel-heading" className="mx-auto max-w-6xl px-6 py-16">
          <h2 id="panel-heading" className="text-3xl font-bold text-white">
            Meet your panel
          </h2>
          <p className="mt-3 max-w-2xl text-zinc-400">
            Five AI participants, each with a personality you will meet in a real placement GD. A hidden director decides
            who speaks next, so no two discussions go the same way.
          </p>
          <ul className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {AI_SPEAKERS.map(id => {
              const character = CHARACTERS[id]
              return (
                <li key={id}>
                  <SpotlightCard className="h-full p-5" spotlightColor={character.spotlight}>
                    <Avatar speaker={id} userName="" size="lg" />
                    <p className={`mt-4 font-semibold ${character.nameClass}`}>{character.name}</p>
                    <p className="text-sm text-zinc-300">{character.role}</p>
                    <p className="mt-3 text-sm leading-relaxed text-zinc-400">{character.blurb}</p>
                  </SpotlightCard>
                </li>
              )
            })}
          </ul>
        </section>

        {/* How it works */}
        <section aria-labelledby="how-heading" className="mx-auto max-w-6xl px-6 py-16">
          <h2 id="how-heading" className="text-3xl font-bold text-white">
            How it works
          </h2>
          <ol className="mt-10 grid gap-4 md:grid-cols-3">
            {STEPS.map((step, index) => (
              <li key={step.title} className="rounded-2xl border border-white/10 bg-white/[0.03] p-6">
                <span
                  aria-hidden="true"
                  className="grid size-9 place-items-center rounded-full bg-violet-500/20 text-sm font-semibold text-violet-200"
                >
                  {index + 1}
                </span>
                <h3 className="mt-4 text-lg font-semibold text-white">{step.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-zinc-400">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* The scorecard */}
        <section aria-labelledby="scorecard-heading" className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-6 py-16 lg:grid-cols-2">
          <div>
            <h2 id="scorecard-heading" className="text-3xl font-bold text-white">
              Feedback you can act on
            </h2>
            <ul className="mt-6 grid gap-4 text-zinc-300">
              <li>
                <span className="font-semibold text-white">Numbers measured, not guessed.</span> Your share of the
                discussion, how soon you spoke and your filler words are counted in code.
              </li>
              <li>
                <span className="font-semibold text-white">Your own words, quoted exactly.</span> Your best and weakest
                moments are checked word for word against the transcript.
              </li>
              <li>
                <span className="font-semibold text-white">What you could have said.</span> The moment you should have
                spoken up, with an answer you could have given.
              </li>
              <li>
                <span className="font-semibold text-white">Progress over time.</span> Your dashboard tracks every score
                and the skill to work on next.
              </li>
            </ul>
          </div>
          <SampleScorecard />
        </section>

        {/* Closing call to action */}
        <section className="mx-auto max-w-6xl px-6 py-20">
          <div className="rounded-3xl border border-violet-400/20 bg-violet-500/[0.07] px-6 py-12 text-center">
            <h2 className="text-3xl font-bold text-white">Your next GD could be your best one</h2>
            <p className="mx-auto mt-3 max-w-xl text-zinc-300">
              Practise as often as you like before placement season. A GD takes as little as five minutes.
            </p>
            <Link to={startLink} className={buttonClass('primary', 'mt-8', 'lg')}>
              Start practising
            </Link>
          </div>
        </section>
      </main>

      <footer className="relative z-10 border-t border-white/10">
        <div className="mx-auto max-w-6xl px-6 py-8 text-sm text-zinc-500">
          GD Arena is a practice tool. What you type in a GD is processed by Google's Gemini API, so don't share anything
          private.
        </div>
      </footer>
    </div>
  )
}
