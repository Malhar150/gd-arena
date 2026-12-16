// Checks a deployed copy of GD Arena from the outside: auth settings, database tables, the
// Edge Functions, the Gemini key and (optionally) the website itself. Takes about 10 seconds.
// It changes nothing and makes one Gemini request (llm-health); every other check is free.
//
// Usage (needs one confirmed account on the project; any account works):
//   node --env-file=.env.local scripts/check-deploy.mjs you@example.com yourPassword [https://your-app.vercel.app]

import { createClient } from '@supabase/supabase-js'

const [email, password, siteUrl] = process.argv.slice(2)
if (!password) {
  console.error('Usage: node --env-file=.env.local scripts/check-deploy.mjs <email> <password> [site URL]')
  process.exit(1)
}

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY
if (!url || !key) {
  console.error('VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY must be set (run with --env-file=.env.local).')
  process.exit(1)
}

const results = []
const report = (level, name, detail = '') => results.push({ level, line: `${level.padEnd(4)}  ${name}${detail ? '  — ' + detail : ''}` })
const pass = (name, detail) => report('PASS', name, detail)
const warn = (name, detail) => report('WARN', name, detail)
const fail = (name, detail) => report('FAIL', name, detail)

const newClient = () => createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

/** Calls an Edge Function and returns its HTTP status and parsed reply, whether it succeeded or not. */
async function invoke(client, name, body) {
  const { data, error } = await client.functions.invoke(name, { body })
  if (!error) return { status: 200, data }
  const response = error.context
  if (!(response instanceof Response)) return { status: 0, data: { error: error.message } }
  return { status: response.status, data: await response.json().catch(() => null) }
}

async function checkAuthSettings() {
  const res = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
  if (!res.ok) return fail('Supabase answers', `HTTP ${res.status}: check VITE_SUPABASE_URL and the publishable key`)
  const settings = await res.json()
  pass('Supabase answers', url)
  if (!settings.external?.email) fail('Email sign-in is turned on', 'Authentication → Sign In / Providers → Email')
  if (settings.mailer_autoconfirm) {
    warn('"Confirm email" is on', 'it is off, so new accounts skip the emailed code')
  } else {
    pass('"Confirm email" is on')
  }
  if (settings.disable_signup) warn('New sign-ups are allowed', 'sign-ups are disabled in Authentication settings')
}

async function checkTables(client, userId) {
  const tables = ['profiles', 'gd_sessions', 'gd_messages', 'gd_scorecards']
  for (const table of tables) {
    const { count, error } = await client.from(table).select('*', { count: 'exact', head: true })
    if (error) {
      fail(`Table ${table} exists`, `${error.message}. Run the migrations (README, step 2)`)
    } else if (table === 'profiles') {
      // The sign-up trigger creates exactly one profile per account, and RLS shows only your own.
      if (count === 1) pass('Table profiles exists, with your profile in it')
      else fail('Your profile exists', `found ${count} rows; the sign-up trigger or RLS is wrong`)
    } else {
      pass(`Table ${table} exists`, `${count} rows visible to you`)
    }
  }
  const { data } = await client.from('profiles').select('id').neq('id', userId)
  if ((data?.length ?? 0) > 0) fail("You can't see other people's profiles", 'Row Level Security is not on')
}

async function checkFunctions(signedIn) {
  // Requests the functions reject before calling Gemini, so these checks cost no quota.
  const probes = [
    { name: 'gd-director', body: {} },
    { name: 'gd-judge', body: { sessionId: 'not-a-session' } },
  ]
  const loggedOut = newClient()
  for (const { name, body } of probes) {
    const anonymous = await invoke(loggedOut, name, body)
    if (anonymous.status === 404) {
      fail(`${name} is deployed`, 'not found. Deploy the functions (README, step 4)')
      continue
    }
    if (anonymous.status === 401) pass(`${name} turns away logged-out callers`)
    // The function checks the caller itself (_shared/auth.ts), so anything but 401 means an old version is deployed.
    else fail(`${name} turns away logged-out callers`, `got HTTP ${anonymous.status}. Deploy the latest functions (README, step 4)`)

    const mine = await invoke(signedIn, name, body)
    if (mine.status === 400) pass(`${name} is deployed and checks its input`)
    else fail(`${name} is deployed and checks its input`, `expected HTTP 400, got ${mine.status}`)
  }

  // sign-up has to work for logged-out visitors, so it takes no login. An empty request is refused
  // before any account is made or any sign-up slot is used.
  const signUp = await invoke(loggedOut, 'sign-up', {})
  if (signUp.status === 404) fail('sign-up is deployed', 'not found. Deploy the functions (README, step 4)')
  else if (signUp.status === 400) pass('sign-up is deployed and checks its input')
  else fail('sign-up is deployed and checks its input', `expected HTTP 400, got ${signUp.status}`)

  const health = await invoke(signedIn, 'llm-health', {})
  if (health.status === 404) return fail('llm-health is deployed', 'not found. Deploy the functions (README, step 4)')
  if (health.data?.keyPresent === false) return fail('Gemini key is set', 'add the GEMINI_API_KEY secret (README, step 3)')
  if (health.data?.overBudget) return warn('Gemini key works', 'not tested: this account has used its requests for today')
  const test = health.data?.test
  if (health.data?.ok) {
    pass('Gemini key works', `${health.data.model} answered in ${health.data.generateMs} ms`)
  } else if (test?.kind === 'rate_limited') {
    warn('Gemini key works', 'the key is valid but the free quota is used up for now; try again later')
  } else {
    fail('Gemini key works', test?.message?.slice(0, 160) ?? `HTTP ${health.status}`)
  }
}

async function checkSite() {
  const home = await fetch(siteUrl).catch(error => ({ ok: false, status: error.message }))
  const html = home.ok ? await home.text() : ''
  if (home.ok && html.includes('<div id="root">')) pass('Website loads', siteUrl)
  else return fail('Website loads', `got ${home.status}. If it asks you to log in to Vercel, use the production domain`)

  // A deep link must serve the app too, or refreshing any page except / gives a 404.
  const deep = await fetch(new URL('/app/gd/new', siteUrl))
  if (deep.ok && (await deep.text()).includes('<div id="root">')) pass('Refreshing an inner page works')
  else fail('Refreshing an inner page works', `HTTP ${deep.status}. vercel.json must rewrite every path to /index.html`)
}

await checkAuthSettings()

const client = newClient()
const { data: login, error: loginError } = await client.auth.signInWithPassword({ email, password })
if (loginError) {
  fail(`Log in as ${email}`, loginError.message)
} else {
  pass(`Log in as ${email}`)
  await checkTables(client, login.user.id)
  await checkFunctions(client)
}
if (siteUrl) await checkSite()

console.log(results.map(result => result.line).join('\n'))
const failures = results.filter(result => result.level === 'FAIL').length
const warnings = results.filter(result => result.level === 'WARN').length
console.log(`\n${failures} failed, ${warnings} warnings, ${results.length - failures - warnings} passed`)
process.exit(failures > 0 ? 1 : 0)
