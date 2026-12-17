import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AppHeader } from '../components/AppHeader'
import SpotlightCard from '../components/reactbits/SpotlightCard'
import { buttonClass } from '../components/ui/button'
import { inputClass } from '../components/ui/input'
import { useAuth } from '../features/auth/AuthContext'
import { PANEL } from '../features/gd/characters'
import { DURATIONS_MINUTES, LIMITS, type Difficulty, type DurationMinutes } from '../features/gd/contract'
import { isDailyLimitError } from '../features/gd/allowance'
import { GdAllowanceNote } from '../features/gd/components/GdAllowanceNote'
import { DIFFICULTY_LABELS } from '../features/gd/format'
import { createSession } from '../features/gd/gdApi'
import { MIN_TOPIC_LENGTH, readRetryChoice, type RetryChoice } from '../features/gd/retry'
import { useGdAllowance } from '../features/gd/useGdAllowance'
import { CATEGORY_LABELS, TOPICS, randomTopic, type TopicCategory } from '../features/gd/topics'
import { useProfile } from '../features/profile/useProfile'

const DIFFICULTY_HINTS: Record<Difficulty, string> = {
  easy: 'Polite panel. Nobody interrupts, and they wait while you type.',
  medium: 'A normal campus GD. Some interruptions and real pushback.',
  hard: 'Crowded and intense. Frequent cut-ins and strong pushback.',
}

/** The browser can read the panel's lines aloud, and turn your speech into text (see features/gd/voice). */
const CAN_SPEAK = typeof window !== 'undefined' && 'speechSynthesis' in window
const CAN_LISTEN = typeof window !== 'undefined' && ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window)

/**
 * The form's starting values. "Try this topic again" on a scorecard links here with that GD's topic,
 * length and difficulty; a listed topic is selected in its category, any other goes in the custom box.
 */
function initialChoice(retry: RetryChoice) {
  const listed = retry.topic ? TOPICS.find(t => t.title.toLowerCase() === retry.topic?.toLowerCase()) : undefined
  return {
    retrying: retry.topic !== undefined,
    category: listed?.category ?? ('tech' as TopicCategory),
    topic: listed?.title ?? TOPICS[0].title,
    customTopic: retry.topic && !listed ? retry.topic : '',
    duration: retry.durationMinutes ?? (5 as DurationMinutes),
    difficulty: retry.difficulty ?? ('medium' as Difficulty),
  }
}

function Segmented<T extends string | number>({
  label,
  options,
  value,
  onChange,
  render,
}: {
  label: string
  options: readonly T[]
  value: T
  onChange: (value: T) => void
  render: (option: T) => string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-white/10 bg-white/5 p-1">
      {options.map(option => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={value === option}
          onClick={() => onChange(option)}
          className={`rounded-lg px-4 py-2 text-sm font-medium transition-colors ${
            value === option ? 'bg-violet-500 text-white' : 'text-zinc-300 hover:bg-white/10'
          }`}
        >
          {render(option)}
        </button>
      ))}
    </div>
  )
}

/** Pick a topic, a duration and a difficulty, then enter the room. */
export function GdSetupPage() {
  const { user } = useAuth()
  const { profile } = useProfile(user?.id)
  const navigate = useNavigate()
  const { state: allowance, now, reload: reloadAllowance, canStart } = useGdAllowance()

  const [searchParams] = useSearchParams()
  const [initial] = useState(() => initialChoice(readRetryChoice(searchParams)))
  const [category, setCategory] = useState<TopicCategory>(initial.category)
  const [topic, setTopic] = useState(initial.topic)
  const [customTopic, setCustomTopic] = useState(initial.customTopic)
  const [duration, setDuration] = useState<DurationMinutes>(initial.duration)
  const [difficulty, setDifficulty] = useState<Difficulty>(initial.difficulty)
  const [starting, setStarting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const chosenTopic = customTopic.trim() || topic
  const topicTooShort = chosenTopic.length < MIN_TOPIC_LENGTH

  function surpriseMe() {
    const pick = randomTopic()
    setCategory(pick.category)
    setTopic(pick.title)
    setCustomTopic('')
  }

  async function start(event: FormEvent) {
    event.preventDefault()
    if (topicTooShort || !canStart) return
    setStarting(true)
    setError(null)
    try {
      const id = await createSession({ topic: chosenTopic, difficulty, durationMinutes: duration })
      navigate(`/app/gd/${id}`)
    } catch (startError) {
      if (isDailyLimitError(startError)) {
        // Another tab or device used the last GD after this page loaded. The note below shows when the next one unlocks.
        setError("You've used all your GDs for now.")
        reloadAllowance()
      } else {
        setError('Could not start the GD. Check your connection and try again.')
      }
      setStarting(false)
    }
  }

  return (
    <div className="min-h-screen">
      <AppHeader displayName={profile?.display_name} />

      <form onSubmit={start} className="mx-auto max-w-6xl px-6 py-10">
        <Link to="/app" className="text-sm text-zinc-400 hover:text-white">
          ← Back to dashboard
        </Link>
        <h1 className="mt-4 text-3xl font-bold text-white">Set up your GD</h1>
        <p className="mt-2 text-zinc-400">Choose what to discuss, for how long, and how tough the panel should be.</p>
        {initial.retrying && (
          <p className="mt-4 max-w-2xl rounded-xl border border-violet-400/20 bg-violet-500/[0.08] px-4 py-3 text-sm text-violet-100">
            Trying this topic again: the topic, length and difficulty are filled in from your last GD. Change anything
            you like. Your next scorecard will show what changed.
          </p>
        )}

        {/* Topic */}
        <section aria-labelledby="topic-heading" className="mt-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 id="topic-heading" className="text-lg font-semibold text-white">
              1. Topic
            </h2>
            <button type="button" onClick={surpriseMe} className={buttonClass('secondary')}>
              🎲 Surprise me
            </button>
          </div>

          <div role="tablist" aria-label="Topic categories" className="mt-4 flex flex-wrap gap-2">
            {(Object.keys(CATEGORY_LABELS) as TopicCategory[]).map(key => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={category === key}
                onClick={() => setCategory(key)}
                className={`rounded-full px-4 py-1.5 text-sm transition-colors ${
                  category === key ? 'bg-white text-zinc-900' : 'bg-white/5 text-zinc-300 hover:bg-white/10'
                }`}
              >
                {CATEGORY_LABELS[key]}
              </button>
            ))}
          </div>

          <div role="radiogroup" aria-label="Topics" className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {TOPICS.filter(t => t.category === category).map(t => {
              const selected = !customTopic.trim() && topic === t.title
              const choose = () => {
                setTopic(t.title)
                setCustomTopic('')
              }
              return (
                <SpotlightCard
                  key={t.title}
                  role="radio"
                  aria-checked={selected}
                  tabIndex={0}
                  onClick={choose}
                  onKeyDown={event => {
                    if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault()
                      choose()
                    }
                  }}
                  spotlightColor="rgba(139, 92, 246, 0.22)"
                  className={`h-full cursor-pointer p-4 outline-offset-2 focus-visible:outline-2 focus-visible:outline-violet-400 ${
                    selected ? 'ring-2 ring-violet-400' : ''
                  }`}
                >
                  <span className="text-sm font-medium leading-snug text-zinc-100">{t.title}</span>
                </SpotlightCard>
              )
            })}
          </div>

          <label htmlFor="custom-topic" className="mt-6 block text-sm font-medium text-zinc-300">
            Or write your own topic
          </label>
          <input
            id="custom-topic"
            className={`${inputClass} mt-2 max-w-2xl`}
            maxLength={LIMITS.topicLength}
            placeholder="e.g. Should internships be paid by law?"
            value={customTopic}
            onChange={event => setCustomTopic(event.target.value)}
          />
        </section>

        {/* Duration and difficulty */}
        <section className="mt-10 grid gap-8 md:grid-cols-2">
          <div>
            <h2 className="text-lg font-semibold text-white">2. Duration</h2>
            <div className="mt-4">
              <Segmented
                label="Duration"
                options={DURATIONS_MINUTES}
                value={duration}
                onChange={setDuration}
                render={minutes => `${minutes} min`}
              />
            </div>
          </div>
          <div>
            <h2 className="text-lg font-semibold text-white">3. Difficulty</h2>
            <div className="mt-4">
              <Segmented
                label="Difficulty"
                options={['easy', 'medium', 'hard'] as const}
                value={difficulty}
                onChange={setDifficulty}
                render={level => DIFFICULTY_LABELS[level]}
              />
            </div>
            <p className="mt-3 text-sm text-zinc-400">{DIFFICULTY_HINTS[difficulty]}</p>
          </div>
        </section>

        {/* The panel */}
        <section aria-labelledby="panel-heading" className="mt-12">
          <h2 id="panel-heading" className="text-lg font-semibold text-white">
            Meet your panel
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {PANEL.map(character => (
              <li key={character.id}>
                <SpotlightCard className="h-full p-4" spotlightColor={character.spotlight}>
                  <p className={`font-semibold ${character.nameClass}`}>{character.name}</p>
                  <p className="text-xs uppercase tracking-wide text-zinc-500">{character.role}</p>
                  <p className="mt-2 text-sm leading-snug text-zinc-300">{character.blurb}</p>
                </SpotlightCard>
              </li>
            ))}
          </ul>
        </section>

        {/* Start */}
        <div className="sticky bottom-0 mt-12 border-t border-white/10 bg-zinc-950/90 py-4 backdrop-blur">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="min-w-0 text-sm text-zinc-400">
              <span className="text-zinc-500">Topic:</span>{' '}
              <span className="font-medium text-white">{chosenTopic || '—'}</span>
              <span className="text-zinc-500">
                {' '}
                · {duration} min · {DIFFICULTY_LABELS[difficulty]}
              </span>
            </p>
            <button
              type="submit"
              disabled={starting || topicTooShort || !canStart}
              className={buttonClass('primary', '', 'lg')}
            >
              {starting ? 'Starting…' : 'Enter the GD room →'}
            </button>
          </div>
          <GdAllowanceNote state={allowance} now={now} onRetry={reloadAllowance} compact={canStart} className="mt-3" />
          {(CAN_SPEAK || CAN_LISTEN) && (
            <p className="mt-2 text-xs text-zinc-500">
              {CAN_SPEAK && 'The panel speaks out loud, so headphones help. You can mute it in the room. '}
              {CAN_LISTEN &&
                "To speak instead of typing, tap the mic in the room. Your browser sends your voice to its speech service (Google's in Chrome, Microsoft's in Edge) to turn it into text; only the text is saved."}
            </p>
          )}
          {error && (
            <p role="alert" className="mt-2 text-sm text-red-300">
              {error}
            </p>
          )}
        </div>
      </form>
    </div>
  )
}
