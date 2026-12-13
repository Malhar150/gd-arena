// Who is calling? Every function that can spend Gemini quota checks this itself.
//
// verify_jwt (on for all our functions) is not enough on its own: the Supabase gateway also accepts
// the project's publishable key, which ships in every visitor's browser, and passes the request on
// as the "anon" role. So a logged-out stranger gets through verify_jwt. Only a signed-in user's
// access token carries the "authenticated" role and a user id.

import { userClient } from './supabase.ts'

/** The signed-in user's id, or null for anyone else (logged out, anonymous, expired or forged token). */
export async function signedInUserId(req: Request): Promise<string | null> {
  const token = req.headers.get('Authorization')?.match(/^Bearer\s+(.+)$/i)?.[1]
  if (!token) return null
  try {
    // Checks the signature and expiry. With asymmetric signing keys this happens locally, using
    // the project's public keys (cached), so it adds no noticeable time to a request.
    const { data, error } = await userClient(req).auth.getClaims(token)
    if (error || !data) return null
    const { role, sub, is_anonymous: isAnonymous } = data.claims
    return role === 'authenticated' && isAnonymous !== true && typeof sub === 'string' ? sub : null
  } catch {
    return null
  }
}
