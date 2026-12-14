// Proves Row Level Security: user B must never see or change user A's profile, GDs, messages or
// scorecards, and the browser can only end a GD, never rewrite it, score it or reopen it.
// Only the gd-judge Edge Function writes scorecards, and it judges only the caller's own ended GDs.
//
// It also checks the daily GD limit can't be dodged from the browser.
//
// Usage (needs two existing, confirmed accounts; user A starts one GD, so A needs a GD left today):
//   node --env-file=.env.local scripts/check-rls.mjs a@example.com passA b@example.com passB

import { createClient } from '@supabase/supabase-js'

const [emailA, passwordA, emailB, passwordB] = process.argv.slice(2)
if (!passwordB) {
  console.error('Usage: node --env-file=.env.local scripts/check-rls.mjs <emailA> <passwordA> <emailB> <passwordB>')
  process.exit(1)
}

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY

/** A separate client per user, so their sessions never mix. */
function newClient() {
  return createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
}

/** Calls the gd-judge Edge Function and returns the HTTP status with the parsed reply. */
async function invokeJudge(client, sessionId) {
  const { data, error } = await client.functions.invoke('gd-judge', { body: { sessionId } })
  return { status: error ? (error.context?.status ?? 0) : 200, data }
}

async function signedInClient(email, password) {
  const client = newClient()
  const { data, error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw new Error(`Could not sign in ${email}: ${error.message}`)
  return { client, userId: data.user.id }
}

const results = []
const check = (name, ok, detail = '') => results.push(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  — ' + detail : ''}`)

const a = await signedInClient(emailA, passwordA)
const b = await signedInClient(emailB, passwordB)

// A can read their own row
const own = await a.client.from('profiles').select('id, display_name').eq('id', a.userId)
check('User A can read own profile', own.data?.length === 1, own.data?.[0]?.display_name)

// B asks for A's row by id: RLS should return nothing
const peek = await b.client.from('profiles').select('*').eq('id', a.userId)
check("User B cannot read user A's profile", peek.data?.length === 0, `rows returned: ${peek.data?.length}`)

// B selects everything: should only ever get their own row
const all = await b.client.from('profiles').select('id')
check('User B sees only their own row', all.data?.length === 1 && all.data[0].id === b.userId, `rows: ${all.data?.length}`)

// B tries to rename A: update matches zero rows
const hijack = await b.client.from('profiles').update({ display_name: 'hacked' }).eq('id', a.userId).select()
check("User B cannot update user A's profile", (hijack.data?.length ?? 0) === 0, hijack.error?.message ?? 'no rows changed')

// B tries to insert a profile row directly: no insert policy, so it must fail
const insert = await b.client.from('profiles').insert({ id: b.userId, display_name: 'dup' })
check('Direct inserts are blocked', Boolean(insert.error), insert.error?.code)

// Logged-out visitors see nothing
const anon = await newClient().from('profiles').select('*')
check('Logged-out visitors see no profiles', (anon.data?.length ?? 0) === 0, `rows: ${anon.data?.length}`)

// ---- GD sessions and messages ---------------------------------------------------------------

const created = await a.client
  .from('gd_sessions')
  .insert({ topic: 'RLS check topic', difficulty: 'easy', duration_minutes: 5 })
  .select('id, user_id')
  .single()
check(
  'User A can create a GD session',
  !created.error && created.data.user_id === a.userId,
  created.error?.hint === 'daily_gd_limit'
    ? 'user A has no GDs left in the last 24 hours: raise their daily_gd_limit (README, "Daily limits")'
    : created.error?.message,
)
const sessionId = created.data?.id

const firstLine = await a.client.from('gd_messages').insert({ session_id: sessionId, speaker: 'user', content: 'Hello panel' })
check('User A can add a message to their live GD', !firstLine.error, firstLine.error?.message)

const peekSession = await b.client.from('gd_sessions').select('id').eq('id', sessionId)
check("User B cannot read user A's GD", peekSession.data?.length === 0, `rows: ${peekSession.data?.length}`)

const peekMessages = await b.client.from('gd_messages').select('id').eq('session_id', sessionId)
check("User B cannot read user A's messages", peekMessages.data?.length === 0, `rows: ${peekMessages.data?.length}`)

const plant = await b.client.from('gd_messages').insert({ session_id: sessionId, speaker: 'vikram', content: 'planted' })
check("User B cannot add messages to user A's GD", Boolean(plant.error), plant.error?.code)

const endForA = await b.client.from('gd_sessions').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('id', sessionId).select()
check("User B cannot end user A's GD", (endForA.data?.length ?? 0) === 0, endForA.error?.code ?? 'no rows changed')

const forged = await b.client.from('gd_sessions').insert({ user_id: a.userId, topic: 'forged', difficulty: 'easy', duration_minutes: 5 })
check('User B cannot create a GD in user A\'s name', Boolean(forged.error), forged.error?.code)

const selfScore = await a.client.from('gd_sessions').update({ overall_score: 100 }).eq('id', sessionId)
check('The browser cannot set its own score', Boolean(selfScore.error), selfScore.error?.code)

const preScored = await a.client.from('gd_sessions').insert({ topic: 'pre-scored', difficulty: 'easy', duration_minutes: 5, overall_score: 99 })
check('A GD cannot be created with a score', Boolean(preScored.error), preScored.error?.code)

const retopic = await a.client.from('gd_sessions').update({ topic: 'rewritten' }).eq('id', sessionId)
check('The browser cannot rewrite the topic', Boolean(retopic.error), retopic.error?.code)

const judgeLive = await invokeJudge(a.client, sessionId)
check('gd-judge refuses a GD that is still live', judgeLive.status === 409, `HTTP ${judgeLive.status}`)

const ended = await a.client
  .from('gd_sessions')
  .update({ status: 'ended', end_reason: 'user_ended', ended_at: new Date().toISOString() })
  .eq('id', sessionId)
  .select('status')
check('User A can end their own GD', ended.data?.[0]?.status === 'ended', ended.error?.message)

const late = await a.client.from('gd_messages').insert({ session_id: sessionId, speaker: 'user', content: 'too late' })
check('No messages can be added after a GD ends', Boolean(late.error), late.error?.code)

const reopen = await a.client.from('gd_sessions').update({ status: 'live', ended_at: null }).eq('id', sessionId).select()
check('An ended GD cannot be reopened', (reopen.data?.length ?? 0) === 0, reopen.error?.code ?? 'no rows changed')

const editLine = await a.client.from('gd_messages').update({ content: 'edited' }).eq('session_id', sessionId).select()
check('Messages cannot be edited afterwards', (editLine.data?.length ?? 0) === 0, editLine.error?.code ?? 'no rows changed')

const anonGds = await newClient().from('gd_sessions').select('id')
check('Logged-out visitors see no GDs', (anonGds.data?.length ?? 0) === 0, `rows: ${anonGds.data?.length}`)

// ---- Scorecards ------------------------------------------------------------------------------
// The GD above has two words from A, so gd-judge saves a "not enough speech" card without an LLM call.

const judgeForB = await invokeJudge(b.client, sessionId)
check("User B cannot get user A's GD judged", judgeForB.status === 404, `HTTP ${judgeForB.status}`)

// The test GD has only a few words, so it is scored with the low caps for a near-silent GD.
// (This makes one real LLM call.)
const judgeForA = await invokeJudge(a.client, sessionId)
const judgedA = judgeForA.data?.scorecard?.judgement
check(
  'User A gets a capped scorecard for their near-silent GD',
  judgeForA.status === 200 && judgedA?.status === 'scored' && judgedA.overall <= 20 && !judgedA.best,
  `HTTP ${judgeForA.status}, ${judgedA?.status}, overall ${judgedA?.overall}`,
)

const ownCard = await a.client.from('gd_scorecards').select('session_id').eq('session_id', sessionId)
check('User A can read their own scorecard', ownCard.data?.length === 1, ownCard.error?.message)

const peekCard = await b.client.from('gd_scorecards').select('session_id').eq('session_id', sessionId)
check("User B cannot read user A's scorecard", peekCard.data?.length === 0, `rows: ${peekCard.data?.length}`)

const allCards = await b.client.from('gd_scorecards').select('session_id, gd_sessions!inner(user_id)')
check(
  'User B sees only scorecards of their own GDs',
  (allCards.data ?? []).every(card => card.gd_sessions.user_id === b.userId),
  allCards.error?.message ?? `rows: ${allCards.data?.length}`,
)

const rescore = await a.client.from('gd_scorecards').update({ judgement: { status: 'scored', overall: 100 } }).eq('session_id', sessionId)
check('The browser cannot edit a scorecard', Boolean(rescore.error), rescore.error?.code)

const unscore = await a.client.from('gd_scorecards').delete().eq('session_id', sessionId)
check('The browser cannot delete a scorecard', Boolean(unscore.error), unscore.error?.code)

// A fresh GD with no scorecard yet, so an insert can only fail because the browser may not write one.
const another = await a.client.from('gd_sessions').insert({ topic: 'RLS forged scorecard', difficulty: 'easy', duration_minutes: 5 }).select('id').single()
const forgedCard = await a.client.from('gd_scorecards').insert({ session_id: another.data?.id, metrics: {}, judgement: { status: 'scored', overall: 100 } })
check('The browser cannot write its own scorecard', Boolean(forgedCard.error), forgedCard.error?.code)

const anonCards = await newClient().from('gd_scorecards').select('session_id')
check('Logged-out visitors see no scorecards', (anonCards.data?.length ?? 0) === 0, anonCards.error?.code ?? `rows: ${anonCards.data?.length}`)

const anonJudge = await invokeJudge(newClient(), sessionId)
check('Logged-out visitors cannot call gd-judge', anonJudge.status === 401 || anonJudge.status === 404, `HTTP ${anonJudge.status}`)

// ---- Daily limit ------------------------------------------------------------------------------

const allowance = await b.client.rpc('my_gd_allowance')
check('User B can read how many GDs they have left', allowance.data?.length === 1, allowance.error?.message ?? `limit ${allowance.data?.[0]?.gd_limit}`)

const raise = await b.client.from('profiles').update({ daily_gd_limit: 1000 }).eq('id', b.userId).select()
check('User B cannot raise their own daily limit', Boolean(raise.error), raise.error?.code ?? 'the update went through')

const usage = await b.client.from('llm_usage').select('*')
check('The request counts are not readable from the browser', Boolean(usage.error), usage.error?.code ?? `rows: ${usage.data?.length}`)

const charge = await b.client.rpc('charge_llm_request', { p_user_id: a.userId })
check("The browser cannot touch anyone's request count", Boolean(charge.error), charge.error?.code)

const anonAllowance = await newClient().rpc('my_gd_allowance')
check('Logged-out visitors cannot read an allowance', Boolean(anonAllowance.error), anonAllowance.error?.code ?? 'returned rows')

console.log(results.join('\n'))
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0)
