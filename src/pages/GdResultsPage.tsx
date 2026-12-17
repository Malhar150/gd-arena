import { useEffect, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { AppHeader } from '../components/AppHeader'
import { FullPageLoader } from '../components/FullPageLoader'
import { buttonClass } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'
import { MissedChance } from '../features/gd/components/scorecard/MissedChance'
import { Moments } from '../features/gd/components/scorecard/Moments'
import { ScoreBreakdown } from '../features/gd/components/scorecard/ScoreBreakdown'
import { ScoreHero } from '../features/gd/components/scorecard/ScoreHero'
import { ScoringStatus } from '../features/gd/components/scorecard/ScoringStatus'
import { SinceLastTry } from '../features/gd/components/scorecard/SinceLastTry'
import { Tips } from '../features/gd/components/scorecard/Tips'
import { YourNumbers } from '../features/gd/components/scorecard/YourNumbers'
import { Transcript, type Highlight } from '../features/gd/components/Transcript'
import type { ChatMessage } from '../features/gd/engine/types'
import { DIFFICULTY_LABELS, formatDateTime, messageElementId } from '../features/gd/format'
import { fetchMessages, fetchSession, type GdHistoryItem, type GdSession } from '../features/gd/gdApi'
import { compareTries, retryLink } from '../features/gd/retry'
import { SCORE_CATEGORIES, type ScoreCategory, type Scorecard, type ScoredJudgement } from '../features/gd/scorecard'
import { usePreviousTry } from '../features/gd/usePreviousTry'
import { useScorecard } from '../features/gd/useScorecard'
import { useProfile } from '../features/profile/useProfile'

type LoadState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'ready'; session: GdSession; messages: ChatMessage[] }

/** After a GD: the scorecard (judged on first visit), then the full transcript. */
export function GdResultsPage() {
  const { sessionId = '' } = useParams()
  // A fresh page for every GD: "Open that scorecard" goes from one results page to another, and
  // nothing from the GD you left (its scorecard, its comparison) may show under the new one.
  return <GdResults key={sessionId} sessionId={sessionId} />
}

function GdResults({ sessionId }: { sessionId: string }) {
  const { user } = useAuth()
  const { profile } = useProfile(user?.id)
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })

  useEffect(() => {
    let cancelled = false
    Promise.all([fetchSession(sessionId), fetchMessages(sessionId)])
      .then(([session, messages]) => {
        if (!cancelled) setLoad(session ? { status: 'ready', session, messages } : { status: 'missing' })
      })
      .catch(() => {
        if (!cancelled) setLoad({ status: 'error' })
      })
    return () => {
      cancelled = true
    }
  }, [sessionId])

  const ended = load.status === 'ready' && load.session.status === 'ended'
  const scorecard = useScorecard(sessionId, ended)
  // Only once this GD is scored: an earlier try is only worth showing next to a score.
  const previous = usePreviousTry(load.status === 'ready' ? load.session : null, scorecard.state.status === 'ready')

  if (load.status === 'loading') return <FullPageLoader />
  const userName = profile?.display_name ?? 'You'

  return (
    <div className="min-h-screen">
      <AppHeader displayName={profile?.display_name} />
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6 sm:py-10">
        <Link to="/app" className="text-sm text-zinc-400 hover:text-white">
          ← Back to dashboard
        </Link>

        {load.status !== 'ready' ? (
          <p role="alert" className="mt-6 text-zinc-300">
            {load.status === 'missing' ? 'This GD could not be found.' : 'Could not load this GD. Check your connection and refresh.'}
          </p>
        ) : load.session.status === 'live' ? (
          <div className="mt-6">
            <h1 className="text-2xl font-bold text-white">This GD is still in progress</h1>
            <Link to={`/app/gd/${load.session.id}`} className={buttonClass('primary', 'mt-4')}>
              Return to the GD room
            </Link>
          </div>
        ) : (
          <>
            <ResultsHeader session={load.session} />
            <div className="mt-8">
              {scorecard.state.status === 'ready' ? (
                <ScorecardBody scorecard={scorecard.state.scorecard} session={load.session} previous={previous} />
              ) : (
                <ScoringStatus state={scorecard.state} onRetry={scorecard.retry} />
              )}
            </div>

            <div className="mt-10 flex flex-wrap gap-3">
              <Link to={retryLink(load.session)} className={buttonClass('primary')}>
                Try this topic again
              </Link>
              <Link to="/app/gd/new" className={buttonClass('secondary')}>
                Pick a new topic
              </Link>
              <Link to="/app" className={buttonClass('secondary')}>
                Back to dashboard
              </Link>
            </div>

            <TranscriptSection
              messages={load.messages}
              userName={userName}
              scorecard={scorecard.state.status === 'ready' ? scorecard.state.scorecard : null}
            />
          </>
        )}
      </main>
    </div>
  )
}

function ResultsHeader({ session }: { session: GdSession }) {
  const date = formatDateTime(session.startedAt)
  return (
    <header className="mt-4">
      <p className="text-sm font-medium text-violet-300">GD scorecard · {date}</p>
      <h1 className="mt-2 text-2xl font-bold text-white sm:text-3xl">{session.topic}</h1>
      <p className="mt-2 text-sm text-zinc-400">
        {DIFFICULTY_LABELS[session.difficulty]} · {session.durationMinutes} min ·{' '}
        {session.endReason === 'user_ended' ? 'ended early' : 'ran the full time'}
      </p>
    </header>
  )
}

function scrollToMessage(messageId: number) {
  document.getElementById(messageElementId(messageId))?.scrollIntoView({ behavior: 'smooth', block: 'center' })
}

function ScorecardBody({ scorecard, session, previous }: { scorecard: Scorecard; session: GdSession; previous: GdHistoryItem | null }) {
  const { judgement, metrics } = scorecard
  const comparison =
    judgement.status === 'scored' && previous?.categoryScores && previous.overallScore !== null
      ? compareTries(
          { overall: previous.overallScore, categories: previous.categoryScores },
          { overall: judgement.overall, categories: mapScores(judgement.scores) },
        )
      : null
  return (
    <div className="space-y-10">
      <ScoreHero judgement={judgement} metrics={metrics} />
      {comparison && previous && <SinceLastTry comparison={comparison} previous={previous} difficulty={session.difficulty} />}
      {judgement.status === 'scored' && <ScoreBreakdown scores={judgement.scores} />}
      <YourNumbers metrics={metrics} />
      {judgement.status === 'scored' && judgement.best && judgement.weakest && (
        <Moments best={judgement.best} weakest={judgement.weakest} onShowInTranscript={scrollToMessage} />
      )}
      {judgement.status === 'scored' && judgement.missedChance && (
        <MissedChance chance={judgement.missedChance} onShowInTranscript={scrollToMessage} />
      )}
      <Tips tips={judgement.tips} />
    </div>
  )
}

function mapScores(scores: ScoredJudgement['scores']): Record<ScoreCategory, number> {
  return Object.fromEntries(SCORE_CATEGORIES.map(c => [c, scores[c].score])) as Record<ScoreCategory, number>
}

function TranscriptSection({
  messages,
  userName,
  scorecard,
}: {
  messages: ChatMessage[]
  userName: string
  scorecard: Scorecard | null
}) {
  const highlights = useMemo(() => {
    const marks = new Map<string, Highlight[]>()
    if (scorecard?.judgement.status !== 'scored') return marks
    const add = (messageId: number, highlight: Highlight) => {
      const key = String(messageId)
      marks.set(key, [...(marks.get(key) ?? []), highlight])
    }
    const { best, weakest, missedChance } = scorecard.judgement
    if (best) add(best.messageId, 'best')
    if (weakest) add(weakest.messageId, 'weakest')
    if (missedChance) add(missedChance.messageId, 'missed')
    return marks
  }, [scorecard])

  return (
    <section aria-labelledby="transcript-heading" className="mt-12">
      <h2 id="transcript-heading" className="text-lg font-semibold text-white">
        Full transcript
      </h2>
      <div className="mt-4 flex max-h-[70vh] flex-col rounded-2xl border border-white/10 bg-white/[0.02]">
        <Transcript messages={messages} userName={userName} followLatest={false} highlights={highlights} />
      </div>
    </section>
  )
}
