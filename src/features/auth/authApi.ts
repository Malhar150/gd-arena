import { AuthError } from '@supabase/supabase-js'
import { supabase } from '../../lib/supabase'

export interface SignUpInput {
  name: string
  email: string
  password: string
}

export interface SignInInput {
  email: string
  password: string
}

export const MIN_PASSWORD_LENGTH = 8

/**
 * Create an account. The display name is stored in the user's metadata, and a
 * database trigger copies it into the `profiles` table.
 *
 * Returns what happened:
 * - 'signed-in': account created and logged in ("Confirm email" is off)
 * - 'check-email': account created, a confirmation email was sent
 * - 'already-registered': this email already has an account, no email was sent
 *
 * The confirmation link sends the user back to the site they signed up on
 * (localhost in development, the Vercel URL in production). Supabase only
 * honours this if the URL is listed under Authentication -> URL Configuration
 * -> Redirect URLs; otherwise it falls back to the project's Site URL.
 */
export type SignUpResult = 'signed-in' | 'check-email' | 'already-registered'

export async function signUp({ name, email, password }: SignUpInput): Promise<SignUpResult> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name.trim() },
      emailRedirectTo: `${window.location.origin}/app`,
    },
  })
  if (error) throw error

  if (data.session) return 'signed-in'

  // With "Confirm email" on, Supabase hides whether an email is already taken:
  // a repeat sign-up "succeeds" with a placeholder user that has no identities,
  // and no email is sent. Detect that so we don't tell people to wait for one.
  if (data.user?.identities?.length === 0) return 'already-registered'

  return 'check-email'
}

export async function signIn({ email, password }: SignInInput) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

/** Turn Supabase auth errors into short messages a user can act on. */
export function friendlyAuthError(error: unknown): string {
  if (!(error instanceof AuthError)) {
    return 'Something went wrong. Please check your connection and try again.'
  }
  switch (error.code) {
    case 'invalid_credentials':
      return 'Wrong email or password.'
    case 'user_already_exists':
    case 'email_exists':
      return 'An account with this email already exists. Try logging in instead.'
    case 'email_not_confirmed':
      return 'Please confirm your email first. Check your inbox for the link.'
    case 'weak_password':
      return `Please choose a stronger password (at least ${MIN_PASSWORD_LENGTH} characters).`
    case 'over_email_send_rate_limit':
    case 'over_request_rate_limit':
      return 'Too many attempts. Please wait a minute and try again.'
    default:
      return error.message
  }
}
