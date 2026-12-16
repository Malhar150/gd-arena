import { AuthApiError } from '@supabase/supabase-js'
import { describe, expect, it } from 'vitest'
import { friendlyAuthError, hasAuthErrorCode, retryAfterSeconds } from './authErrors'
import { isValidCode, looksLikeEmail, normaliseCode, normaliseEmail, validateNewPassword } from './validation'

const apiError = (code: string, message = 'raw message', status = 400) => new AuthApiError(message, status, code)

describe('validateNewPassword', () => {
  it('rejects short passwords', () => {
    expect(validateNewPassword('short')).toMatch(/at least 8/)
  })

  it('rejects a confirmation that does not match', () => {
    expect(validateNewPassword('longenough1', 'longenough2')).toMatch(/don't match/)
  })

  it('accepts a long enough password, with or without a confirmation', () => {
    expect(validateNewPassword('longenough1')).toBeNull()
    expect(validateNewPassword('longenough1', 'longenough1')).toBeNull()
  })
})

describe('codes', () => {
  it('keeps only digits from a pasted code', () => {
    expect(normaliseCode(' 123 456 ')).toBe('123456')
    expect(normaliseCode('123-456')).toBe('123456')
  })

  it('stops at 10 digits', () => {
    expect(normaliseCode('1234567890123')).toBe('1234567890')
  })

  it('needs 6 to 10 digits', () => {
    expect(isValidCode('12345')).toBe(false)
    expect(isValidCode('123456')).toBe(true)
    expect(isValidCode('12345678')).toBe(true)
    expect(isValidCode('12345a')).toBe(false)
  })
})

describe('emails', () => {
  it('trims and lower-cases', () => {
    expect(normaliseEmail('  You@Example.COM ')).toBe('you@example.com')
  })

  it('catches obvious typos', () => {
    expect(looksLikeEmail('you@example.com')).toBe(true)
    expect(looksLikeEmail('you@example')).toBe(false)
    expect(looksLikeEmail('you example.com')).toBe(false)
  })
})

describe('friendlyAuthError', () => {
  it('explains a wrong or expired code', () => {
    expect(friendlyAuthError(apiError('otp_expired', 'Token has expired or is invalid', 403))).toMatch(/wrong or has expired/)
  })

  it('says how long to wait when Supabase gives a number', () => {
    const error = apiError('over_email_send_rate_limit', 'For security purposes, you can only request this after 42 seconds.', 429)
    expect(retryAfterSeconds(error)).toBe(42)
    expect(friendlyAuthError(error)).toBe('Please wait 42 seconds before asking for another email.')
  })

  it('falls back to a general wait when it does not', () => {
    const error = apiError('over_email_send_rate_limit', 'email rate limit exceeded', 429)
    expect(retryAfterSeconds(error)).toBeNull()
    expect(friendlyAuthError(error)).toMatch(/few minutes/)
  })

  it('does not leak setup problems to users', () => {
    expect(friendlyAuthError(apiError('email_address_not_authorized', 'Email address not authorized'))).not.toMatch(/authorized/)
  })

  it('explains a failed email send without the raw Supabase message', () => {
    const error = apiError('unexpected_failure', 'Error sending recovery email', 500)
    expect(friendlyAuthError(error)).toMatch(/can't send emails right now/)
  })

  it('explains the hourly sign-up limit', () => {
    expect(friendlyAuthError(apiError('signup_limit_reached', 'Too many', 429))).toMatch(/last hour/)
  })

  it('handles reusing the old password', () => {
    expect(friendlyAuthError(apiError('same_password'))).toMatch(/different from your old one/)
  })

  it('handles errors that are not from Supabase', () => {
    expect(friendlyAuthError(new Error('boom'))).toMatch(/check your connection/)
    expect(hasAuthErrorCode(new Error('boom'), 'otp_expired')).toBe(false)
  })

  it('matches error codes', () => {
    expect(hasAuthErrorCode(apiError('email_not_confirmed'), 'email_not_confirmed')).toBe(true)
  })
})
