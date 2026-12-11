// Proves Row Level Security on `profiles`: user B must not see or change user A's row.
//
// Usage (needs two existing, confirmed accounts):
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

console.log(results.join('\n'))
process.exit(results.some(r => r.startsWith('FAIL')) ? 1 : 0)
