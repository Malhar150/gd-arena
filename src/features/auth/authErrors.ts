import { AuthError } from '@supabase/supabase-js'
import { MIN_PASSWORD_LENGTH } from './validation'

/** True if this is a Supabase auth error with the given error code. */
export function hasAuthErrorCode(error: unknown, code: string): boolean {
  return error instanceof AuthError && error.code === code
}

/**
 * Supabase's "slow down" error says how long to wait, e.g.
 * "For security purposes, you can only request this after 42 seconds."
 */
export function retryAfterSeconds(error: unknown): number | null {
  if (!(error instanceof AuthError)) return null
  const match = /after (\d+) seconds?/.exec(error.message)
  return match ? Number(match[1]) : null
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
      return 'Please confirm your email first.'
    case 'otp_expired':
      return 'That code is wrong or has expired. Check the newest email, or send a new code.'
    case 'weak_password':
      return `Please choose a stronger password (at least ${MIN_PASSWORD_LENGTH} characters).`
    case 'same_password':
      return 'Your new password must be different from your old one.'
    case 'validation_failed':
      return 'Please enter a valid email address.'
    case 'email_address_not_authorized':
      return "We can't send emails to this address right now. Please try again later."
    case 'session_not_found':
    case 'session_expired':
      return 'Your reset session has expired. Please start again.'
    case 'over_email_send_rate_limit': {
      const seconds = retryAfterSeconds(error)
      return seconds
        ? `Please wait ${seconds} seconds before asking for another email.`
        : 'Too many emails sent. Please wait a few minutes and try again.'
    }
    case 'over_request_rate_limit':
      return 'Too many attempts. Please wait a minute and try again.'
    case 'signup_limit_reached':
      return 'Too many new accounts from your network in the last hour. Please try again later.'
    default:
      // Supabase couldn't send an email (its email settings are broken or missing).
      if (/error sending .*email/i.test(error.message)) {
        return "We can't send emails right now, so this isn't available. Please try again later."
      }
      return error.message
  }
}
