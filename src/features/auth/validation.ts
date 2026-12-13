// Rules for passwords and email codes, kept free of Supabase so they are easy to unit test.

export const MIN_PASSWORD_LENGTH = 8

/** Supabase sends 6-digit codes by default. A project can be set to send up to 10. */
export const CODE_LENGTH = 6
export const MAX_CODE_LENGTH = 10

/** Supabase allows one email per address per minute, so "Send a new code" waits this long. */
export const RESEND_COOLDOWN_SECONDS = 60

/** Returns a message if the new password is unusable, or null if it is fine. */
export function validateNewPassword(password: string, confirmation?: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`
  }
  if (confirmation !== undefined && confirmation !== password) {
    return "The two passwords don't match."
  }
  return null
}

/** Keep only digits, so a code typed or pasted as "123 456" or "123-456" still works. */
export function normaliseCode(raw: string): string {
  return raw.replace(/\D/g, '').slice(0, MAX_CODE_LENGTH)
}

export function isValidCode(code: string): boolean {
  return code.length >= CODE_LENGTH && code.length <= MAX_CODE_LENGTH && /^\d+$/.test(code)
}

/** Trim and lower-case, so "  You@Example.com" and "you@example.com" are the same account. */
export function normaliseEmail(raw: string): string {
  return raw.trim().toLowerCase()
}

/** A light check that catches typos before we ask Supabase; Supabase does the real validation. */
export function looksLikeEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
}
