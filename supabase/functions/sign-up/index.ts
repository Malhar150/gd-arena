// Sign-up without an emailed code. Creates the account already confirmed, so the app can log the
// person in straight away with their password.
//
// Why this exists: Supabase's own sign-up sends a confirmation code by email, and email isn't
// working on the live site yet (see "Setting up email" in the README). Once it is, the app can go
// back to supabase.auth.signUp and this function can be deleted.
//
// Logged-out visitors call this. verify_jwt stays on, as for every function: the gateway lets the
// site's publishable key through as the "anon" role and turns away calls with no key at all. Since
// no login is checked here, the function checks its input itself and stops bulk sign-ups with an
// hourly limit per network (the claim_signup_slot migration).

import { handlePreflight, json } from '../_shared/http.ts'
import { clientIp, hashIp, parseSignUpInput } from '../_shared/signup.ts'
import { adminClient, secretKey } from '../_shared/supabase.ts'

Deno.serve(async req => {
  const preflight = handlePreflight(req)
  if (preflight) return preflight
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)

  const parsed = parseSignUpInput(await req.json().catch(() => null))
  if (!parsed.ok) return json({ error: parsed.error, code: parsed.code }, 400)
  const { name, email, password } = parsed.value

  const admin = adminClient()
  const { data: allowed, error: limitError } = await admin.rpc('claim_signup_slot', {
    p_ip_hash: await hashIp(clientIp(req), secretKey()),
  })
  if (limitError) {
    // Without the limit anyone could create accounts in bulk, so refuse rather than skip it.
    console.error(`Could not check the sign-up limit: ${limitError.message}`)
    return json({ error: 'Sign-up is unavailable right now. Please try again in a minute.' }, 503)
  }
  if (allowed !== true) {
    return json(
      { error: 'Too many new accounts from your network in the last hour. Please try again later.', code: 'signup_limit_reached' },
      429,
    )
  }

  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    // The on_auth_user_created trigger copies this into the profiles table.
    user_metadata: { display_name: name },
  })
  if (!error) return json({ ok: true }, 201)

  if (error.code === 'email_exists' || error.code === 'user_already_exists') {
    return json({ error: 'An account with this email already exists.', code: 'email_exists' }, 409)
  }
  if (error.code === 'weak_password') return json({ error: error.message, code: 'weak_password' }, 400)
  if (error.code === 'validation_failed' || error.code === 'email_address_invalid') {
    return json({ error: 'Please enter a valid email address.', code: 'validation_failed' }, 400)
  }
  console.error(`Could not create the account: ${error.code ?? error.status} ${error.message}`)
  return json({ error: 'Could not create your account. Please try again.' }, 500)
})
