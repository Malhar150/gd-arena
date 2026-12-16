import { AuthApiError } from '@supabase/supabase-js'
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

/**
 * Returns what happened:
 * - 'signed-in': account created and logged in
 * - 'already-registered': this email already has an account
 */
export type SignUpResult = 'signed-in' | 'already-registered'

/**
 * Create an account and log in. The sign-up Edge Function creates the account already confirmed,
 * because the live site can't send confirmation emails yet (see "Setting up email" in the README).
 * The display name goes into the user's metadata, and a database trigger copies it into `profiles`.
 */
export async function signUp({ name, email, password }: SignUpInput): Promise<SignUpResult> {
  const { error } = await supabase.functions.invoke('sign-up', { body: { name: name.trim(), email, password } })
  if (error) {
    const { message, status, code } = await signUpError(error)
    if (code === 'email_exists') return 'already-registered'
    // An AuthApiError, so friendlyAuthError() explains it like any other Supabase auth error.
    throw new AuthApiError(message, status, code)
  }

  await signIn({ email, password })
  return 'signed-in'
}

/** The sign-up function answers errors with {"error": "...", "code": "..."}. */
async function signUpError(error: unknown): Promise<{ message: string; status: number; code: string | undefined }> {
  const context = (error as { context?: unknown }).context
  if (context instanceof Response) {
    const body = await context.json().catch(() => null)
    if (typeof body?.error === 'string') {
      return { message: body.error, status: context.status, code: typeof body.code === 'string' ? body.code : undefined }
    }
    return { message: 'Could not create your account. Please try again.', status: context.status, code: undefined }
  }
  // No response at all: offline, or the request was blocked.
  return { message: 'Could not reach the server. Please check your connection and try again.', status: 0, code: undefined }
}

export async function signIn({ email, password }: SignInInput) {
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw error
}

/** Check the code from the sign-up email. On success the user is confirmed and logged in. */
export async function verifySignupCode(email: string, code: string) {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' })
  if (error) throw error
}

/** Email a fresh sign-up code. Codes from earlier emails stop working. */
export async function resendSignupCode(email: string) {
  const { error } = await supabase.auth.resend({ type: 'signup', email })
  if (error) throw error
}

/**
 * Email a password reset code. Supabase answers the same way whether or not the
 * address has an account, so this can't be used to find out who has signed up.
 */
export async function sendPasswordResetCode(email: string) {
  const { error } = await supabase.auth.resetPasswordForEmail(email)
  if (error) throw error
}

/** Check the reset code. On success the user is logged in and can choose a new password. */
export async function verifyPasswordResetCode(email: string, code: string) {
  const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'recovery' })
  if (error) throw error
}

/**
 * Change the logged-in user's password, then log out every other session, so
 * anyone who knew the old password loses access too. Supabase emails a
 * "password changed" notice if that notification is turned on.
 */
export async function setNewPassword(password: string) {
  const { error } = await supabase.auth.updateUser({ password })
  if (error) throw error
  // The password is already changed; failing to end other sessions shouldn't undo that.
  await supabase.auth.signOut({ scope: 'others' })
}
