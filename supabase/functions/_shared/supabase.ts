// Supabase clients for Edge Functions.
//
// userClient: acts as the signed-in user, so Row Level Security still applies. Reading a row
//             through it proves the user owns that row.
// adminClient: uses the project's secret key and bypasses RLS. Only for writes the browser must
//             never make itself, such as saving a scorecard.
//
// Supabase injects SUPABASE_URL, SUPABASE_PUBLISHABLE_KEYS and SUPABASE_SECRET_KEYS into every
// function. The new keys are used because the legacy anon and service_role keys are being retired.

import { createClient, type SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0'

function env(name: string): string {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`${name} is not set`)
  return value
}

/** SUPABASE_PUBLISHABLE_KEYS / SUPABASE_SECRET_KEYS are JSON objects of named keys: use "default". */
function namedKey(name: 'SUPABASE_PUBLISHABLE_KEYS' | 'SUPABASE_SECRET_KEYS'): string {
  const keys = JSON.parse(env(name)) as Record<string, string>
  if (!keys.default) throw new Error(`${name} has no "default" key`)
  return keys.default
}

const serverOptions = { auth: { persistSession: false, autoRefreshToken: false } }

export function userClient(req: Request): SupabaseClient {
  const authorization = req.headers.get('Authorization') ?? ''
  return createClient(env('SUPABASE_URL'), namedKey('SUPABASE_PUBLISHABLE_KEYS'), {
    ...serverOptions,
    global: { headers: { Authorization: authorization } },
  })
}

export function adminClient(): SupabaseClient {
  return createClient(env('SUPABASE_URL'), secretKey(), serverOptions)
}

/** The project's secret key. Never send it to the browser or put it in a response. */
export function secretKey(): string {
  return namedKey('SUPABASE_SECRET_KEYS')
}
