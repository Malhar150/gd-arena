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
 * Create an account. The display name is stored in the user's metadata, and a
 * database trigger copies it into the `profiles` table.
 *
 * Returns what happened:
 * - 'signed-in': account created and logged in ("Confirm email" is off)
 * - 'check-email': account created, an email with a confirmation code was sent
 * - 'already-registered': this email already has an account, no email was sent
 */
export type SignUpResult = 'signed-in' | 'check-email' | 'already-registered'

export async function signUp({ name, email, password }: SignUpInput): Promise<SignUpResult> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { display_name: name.trim() },
      // Only used if the email template still has Supabase's default link instead of the code.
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
