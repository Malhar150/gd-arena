import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { AppHeader } from '../components/AppHeader'
import { FullPageLoader } from '../components/FullPageLoader'
import { buttonClass } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'
import { Transcript } from '../features/gd/components/Transcript'
import type { ChatMessage } from '../features/gd/engine/types'
import { DIFFICULTY_LABELS } from '../features/gd/format'
import { fetchMessages, fetchSession, type GdSession } from '../features/gd/gdApi'
import { useProfile } from '../features/profile/useProfile'

type LoadState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'ready'; session: GdSession; messages: ChatMessage[] }

/**
 * After a GD: what happened, with the full transcript.
 * The scored feedback (phase 3) will be added at the top of this page.
 */
export function GdResultsPage() {
  const { sessionId = '' } = useParams()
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

  if (load.status === 'loading') return <FullPageLoader />
  const userName = profile?.display_name ?? 'You'

  return (
    <div className="min-h-screen">
      <AppHeader displayName={profile?.display_name} />
      <main className="mx-auto max-w-4xl px-6 py-10">
        <Link to="/app" className="text-sm text-zinc-400 hover:text-white">
          ← Back to dashboard
        </Link>

        {load.status !== 'ready' ? (
          <p role="alert" className="mt-6 text-zinc-300">
            {load.status === 'missing' ? 'This GD could not be found.' : 'Could not load this GD. Check your connection and refresh.'}
          </p>
        ) : (
          <ResultsBody session={load.session} messages={load.messages} userName={userName} />
        )}
      </main>
    </div>
  )
}

function ResultsBody({ session, messages, userName }: { session: GdSession; messages: ChatMessage[]; userName: string }) {
  const yours = messages.filter(m => m.speaker === 'user')
  const concluded = yours.some(m => m.flags.isConclusion)
  const date = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(session.startedAt))

  if (session.status === 'live') {
    return (
      <div className="mt-6">
        <h1 className="text-2xl font-bold text-white">This GD is still in progress</h1>
        <Link to={`/app/gd/${session.id}`} className={buttonClass('primary', 'mt-4')}>
          Return to the GD room
        </Link>
      </div>
    )
  }

  return (
    <>
      <h1 className="mt-4 text-3xl font-bold text-white">GD complete</h1>
      <p className="mt-2 text-lg text-zinc-200">{session.topic}</p>
      <p className="mt-1 text-sm text-zinc-500">
        {date} · {DIFFICULTY_LABELS[session.difficulty]} · {session.durationMinutes} min ·{' '}
        {session.endReason === 'user_ended' ? 'ended early' : 'ran the full time'}
      </p>

      <dl className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <dt className="text-xs uppercase tracking-wide text-zinc-500">Your messages</dt>
          <dd className="mt-1 text-2xl font-semibold text-white">{yours.length}</dd>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <dt className="text-xs uppercase tracking-wide text-zinc-500">Total lines</dt>
          <dd className="mt-1 text-2xl font-semibold text-white">{messages.length}</dd>
        </div>
        <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
          <dt className="text-xs uppercase tracking-wide text-zinc-500">You concluded</dt>
          <dd className="mt-1 text-2xl font-semibold text-white">{concluded ? 'Yes' : 'No'}</dd>
        </div>
      </dl>

      <p className="mt-6 rounded-xl bg-violet-500/10 px-4 py-3 text-sm text-violet-100 ring-1 ring-violet-400/20">
        Your detailed scorecard (scores, best and weakest moments, and tips) is the next feature being built.
      </p>

      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/app/gd/new" className={buttonClass('primary')}>
          Start another GD
        </Link>
      </div>

      <h2 className="mt-12 text-lg font-semibold text-white">Full transcript</h2>
      <div className="mt-4 flex max-h-[70vh] flex-col rounded-2xl border border-white/10 bg-white/[0.02]">
        <Transcript messages={messages} userName={userName} followLatest={false} />
      </div>
    </>
  )
}
