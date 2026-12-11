// Scans the production build (dist/) for secrets that must never reach the browser.
// Run after `npm run build`:  npm run check:bundle
//
// What counts as a leak:
// - Google / Gemini API keys (they start with "AIza")
// - Supabase secret keys (sb_secret_...) or any JWT whose role is not "anon"
//   (the legacy service_role key is a JWT)
// - The names of server-only environment variables

import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

const DIST = 'dist'

const patterns = [
  { name: 'Google/Gemini API key', regex: /AIza[0-9A-Za-z_-]{35}/g },
  { name: 'Supabase secret key', regex: /sb_secret_[0-9A-Za-z_-]+/g },
  { name: 'Server-only env var name', regex: /GEMINI_API_KEY|SUPABASE_SERVICE_ROLE_KEY|ANTHROPIC_API_KEY/g },
]

const JWT = /eyJ[0-9A-Za-z_-]+\.eyJ[0-9A-Za-z_-]+\.[0-9A-Za-z_-]+/g

function listFiles(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? listFiles(path) : [path]
  })
}

function jwtRole(token) {
  try {
    const payload = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'))
    return payload.role ?? null
  } catch {
    return null
  }
}

let files
try {
  files = listFiles(DIST).filter(f => /\.(js|html|css|json|map|txt)$/.test(f))
} catch {
  console.error(`No ${DIST}/ folder found. Run "npm run build" first.`)
  process.exit(1)
}

const problems = []

for (const file of files) {
  const text = readFileSync(file, 'utf8')

  for (const { name, regex } of patterns) {
    for (const match of text.matchAll(regex)) {
      problems.push(`${file}: ${name} -> ${match[0].slice(0, 12)}…`)
    }
  }

  for (const match of text.matchAll(JWT)) {
    const role = jwtRole(match[0])
    if (role && role !== 'anon') {
      problems.push(`${file}: JWT with role "${role}" -> ${match[0].slice(0, 12)}…`)
    }
  }
}

if (problems.length > 0) {
  console.error('Secret check FAILED. These must not be in the browser bundle:')
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}

console.log(`Secret check passed: scanned ${files.length} files in ${DIST}/, no secrets found.`)
