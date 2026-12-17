import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { FullPageLoader } from '../components/FullPageLoader'
import { Logo } from '../components/Logo'
import { buttonClass } from '../components/ui/button'
import { useAuth } from '../features/auth/AuthContext'
import { Composer } from '../features/gd/components/Composer'
import { GdTimer } from '../features/gd/components/GdTimer'
import { ParticipantList } from '../features/gd/components/ParticipantList'
import { Transcript } from '../features/gd/components/Transcript'
import { VoiceToggle } from '../features/gd/components/VoiceToggle'
import { GdEngine } from '../features/gd/engine/GdEngine'
import type { ChatMessage, GdSnapshot } from '../features/gd/engine/types'
import { DIFFICULTY_LABELS, formatClock } from '../features/gd/format'
import { callDirector, endSession, fetchMessages, fetchSession, saveMessage, type GdSession } from '../features/gd/gdApi'
import { useGdSnapshot } from '../features/gd/useGdEngine'
import { usePanelVoice, type PanelVoiceControls } from '../features/gd/voice/usePanelVoice'
import { useProfile } from '../features/profile/useProfile'

/** A GD left open this long after its time ran out is closed instead of resumed. */
const STALE_AFTER_MS = 10 * 60_000

type LoadState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'error' }
  | { status: 'ready'; session: GdSession; messages: ChatMessage[] }

function StatusBar({ snapshot, voice, onFinish }: { snapshot: GdSnapshot; voice: PanelVoiceControls; onFinish: () => void }) {
  const notes: { tone: 'amber' | 'red' | 'violet' | 'zinc'; text: string; action?: { label: string; onClick: () => void } }[] = []
  if (voice.problem === 'blocked') {
    notes.push({
      tone: 'violet',
      text: 'Your browser is keeping the panel silent until you allow sound.',
      action: { label: 'Turn on voices', onClick: voice.unlock },
    })
  }
  if (voice.problem === 'unavailable') {
    notes.push({
      tone: 'zinc',
      text: "The panel's voices aren't working in this browser, so this GD is text only. Chrome or Edge work best.",
      action: { label: 'Hide', onClick: () => voice.setEnabled(false) },
    })
  }
  if (snapshot.panelThinking) notes.push({ tone: 'amber', text: 'The panel is thinking…' })
  if (snapshot.connectionProblem) notes.push({ tone: 'red', text: 'Having trouble reaching the panel. Retrying…' })
  if (snapshot.saveProblem) notes.push({ tone: 'red', text: 'Some messages could not be saved. Check your connection.' })
  if (snapshot.phase === 'conclusions') notes.push({ tone: 'zinc', text: "Time's up. The panel is concluding, and you're next." })
  if (snapshot.phase === 'user_conclusion' && snapshot.conclusionSecondsLeft !== null) {
    notes.push({
      tone: 'violet',
      text: `Your turn to conclude: summarise the discussion and your stand (${formatClock(snapshot.conclusionSecondsLeft)} left).`,
      action: { label: 'Skip', onClick: onFinish },
    })
  }
  if (snapshot.phase === 'ending' || snapshot.phase === 'ended') notes.push({ tone: 'zinc', text: 'Wrapping up and saving the discussion…' })
  if (notes.length === 0) return null

  const tones = {
    amber: 'bg-amber-500/10 text-amber-200 ring-amber-400/20',
    red: 'bg-red-500/10 text-red-200 ring-red-400/20',
    violet: 'bg-violet-500/15 text-violet-100 ring-violet-400/30',
    zinc: 'bg-white/5 text-zinc-300 ring-white/10',
  }
  return (
    <div role="status" className="flex flex-col gap-2 border-b border-white/5 px-4 py-3 sm:px-6">
      {notes.map(note => (
        <div key={note.text} className={`mx-auto flex w-full max-w-3xl items-center gap-3 rounded-xl px-4 py-2 text-sm ring-1 ${tones[note.tone]}`}>
          <span className="flex-1">{note.text}</span>
          {note.action && (
            <button type="button" onClick={note.action.onClick} className="text-xs font-semibold underline underline-offset-2">
              {note.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  )
}

/** The live GD: transcript, panel, timer and message box. All the timing lives in GdEngine. */
export function GdRoomPage() {
  const { sessionId = '' } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { profile, loading: profileLoading } = useProfile(user?.id)
  const [load, setLoad] = useState<LoadState>({ status: 'loading' })
  const [confirmingEnd, setConfirmingEnd] = useState(false)
  const resultsPath = `/app/gd/${sessionId}/results`

  // 1. Load the session and anything already said, so a reload resumes the GD.
  useEffect(() => {
    let cancelled = false
    async function loadSession() {
      try {
        const session = await fetchSession(sessionId)
        if (cancelled) return
        if (!session) return setLoad({ status: 'missing' })
        if (session.status === 'ended') return navigate(resultsPath, { replace: true })

        const endsAt = Date.parse(session.startedAt) + session.durationMinutes * 60_000
        if (Date.now() > endsAt + STALE_AFTER_MS) {
          await endSession(session.id, 'time_up')
          if (!cancelled) navigate(resultsPath, { replace: true })
          return
        }
        const messages = await fetchMessages(session.id)
        if (!cancelled) setLoad({ status: 'ready', session, messages })
      } catch {
        if (!cancelled) setLoad({ status: 'error' })
      }
    }
    void loadSession()
    return () => {
      cancelled = true
    }
  }, [sessionId, navigate, resultsPath])

  // 2. Build the engine once the session and the user's name are known, and run it while mounted.
  const userName = profile?.display_name ?? user?.email?.split('@')[0] ?? 'You'
  const engine = useMemo(() => {
    if (load.status !== 'ready' || profileLoading) return null
    const { session, messages } = load
    return new GdEngine(
      {
        topic: session.topic,
        difficulty: session.difficulty,
        durationMinutes: session.durationMinutes,
        userName,
        startedAt: Date.parse(session.startedAt),
      },
      messages,
      {
        callDirector,
        saveMessage: message => saveMessage(session.id, message),
        endSession: reason => endSession(session.id, reason),
      },
    )
  }, [load, profileLoading, userName])

  useEffect(() => {
    if (!engine) return
    // The panel waits while this tab is in the background (see GdEngine.setAway).
    const onVisibilityChange = () => engine.setAway(document.visibilityState === 'hidden')
    onVisibilityChange()
    document.addEventListener('visibilitychange', onVisibilityChange)
    engine.start()
    return () => {
      document.removeEventListener('visibilitychange', onVisibilityChange)
      engine.stop()
    }
  }, [engine])
  const snapshot = useGdSnapshot(engine)
  // Reads each panel line aloud; the engine waits for it (see GdEngine.setPanelSpeaking).
  const voice = usePanelVoice(engine, snapshot)

  // 3. Once everything is saved, show the results.
  const phase = snapshot?.phase
  useEffect(() => {
    if (phase === 'ended') navigate(resultsPath, { replace: true })
  }, [phase, navigate, resultsPath])

  // 4. Ask before closing or reloading the tab in the middle of a GD.
  const live = phase !== undefined && phase !== 'ended'
  useEffect(() => {
    if (!live) return
    const warn = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [live])

  const counts = useMemo(() => {
    const result: Record<string, number> = {}
    for (const message of snapshot?.messages ?? []) result[message.speaker] = (result[message.speaker] ?? 0) + 1
    return result
  }, [snapshot?.messages])

  if (load.status === 'missing' || load.status === 'error') {
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-2xl font-bold text-white">{load.status === 'missing' ? 'GD not found' : 'Could not load this GD'}</h1>
        <p className="text-zinc-400">
          {load.status === 'missing'
            ? 'It may have been started from another account.'
            : 'Check your connection and try again.'}
        </p>
        <Link to="/app" className={buttonClass('secondary')}>
          Back to dashboard
        </Link>
      </main>
    )
  }
  if (load.status !== 'ready' || !engine || !snapshot) return <FullPageLoader />

  const { session } = load
  const closing = snapshot.phase === 'ending' || snapshot.phase === 'ended'
  const concluding = snapshot.phase === 'conclusions' || snapshot.phase === 'user_conclusion'

  function requestEnd() {
    if (concluding) engine?.endNow()
    else setConfirmingEnd(true)
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="border-b border-white/10 bg-zinc-950/80 backdrop-blur">
        <div className="flex items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
          <Logo to="/app" compact />
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-sm font-semibold text-white sm:text-base" title={session.topic}>
              {session.topic}
            </h1>
            <p className="truncate text-xs text-zinc-500">
              {DIFFICULTY_LABELS[session.difficulty]} · {session.durationMinutes} min
            </p>
          </div>
          <GdTimer secondsLeft={snapshot.secondsLeft} />
          {voice.supported && <VoiceToggle on={voice.enabled} onChange={voice.setEnabled} />}
          <button type="button" onClick={requestEnd} disabled={closing} className={buttonClass('secondary', 'shrink-0', 'compact')}>
            {concluding ? 'Finish' : 'End GD'}
          </button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="border-b border-white/10 px-3 py-2 lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:p-4">
          <ParticipantList
            userName={userName}
            typingSpeaker={snapshot.typingSpeaker}
            speakingSpeaker={voice.speaker}
            voicesOn={voice.enabled}
            counts={counts}
          />
        </aside>

        <main className="flex min-h-0 flex-1 flex-col">
          <StatusBar snapshot={snapshot} voice={voice} onFinish={() => engine.endNow()} />
          <Transcript
            messages={snapshot.messages}
            userName={userName}
            typingSpeaker={snapshot.typingSpeaker}
            speakingMessageId={voice.speakingMessageId}
            voicesOn={voice.enabled}
          />
          <Composer
            disabled={closing || snapshot.messages.length === 0}
            placeholder={concluding ? 'Write your conclusion…' : 'Make your point… (Enter sends)'}
            onSend={(text, spoken) => engine.sendUserMessage(text, { spoken })}
            onTypingChange={typing => engine.setUserTyping(typing)}
            onSpeakingChange={speaking => {
              // You have the floor: the panel holds back and whoever was talking stops.
              engine.setUserSpeaking(speaking)
              if (speaking) voice.silence()
            }}
            panelSpeaking={voice.speaker !== null}
          />
        </main>
      </div>

      {confirmingEnd && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6" role="presentation">
          <div role="alertdialog" aria-modal="true" aria-labelledby="end-title" className="w-full max-w-sm rounded-2xl border border-white/10 bg-zinc-900 p-6">
            <h2 id="end-title" className="text-lg font-semibold text-white">
              End the GD now?
            </h2>
            <p className="mt-2 text-sm text-zinc-400">
              You'll skip the conclusion round, and the GD will be saved as ended early.
            </p>
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" autoFocus onClick={() => setConfirmingEnd(false)} className={buttonClass('ghost')}>
                Keep going
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmingEnd(false)
                  engine.endNow()
                }}
                className={buttonClass('danger')}
              >
                End GD
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
