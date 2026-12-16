// Input checks and IP hashing for the sign-up Edge Function. Kept free of Supabase and Deno so the
// unit tests can run them in Node.

/** The same limits as the app's sign-up form and the profiles table. */
export const MIN_PASSWORD_LENGTH = 8
/** Supabase stores passwords with bcrypt, which ignores everything after 72 bytes. */
export const MAX_PASSWORD_BYTES = 72
export const MAX_NAME_LENGTH = 60
const MAX_EMAIL_LENGTH = 254

export interface SignUpInput {
  name: string
  email: string
  password: string
}

/** `code` matches the Supabase auth error codes the app already knows how to explain. */
export type ParsedSignUp =
  | { ok: true; value: SignUpInput }
  | { ok: false; error: string; code: 'validation_failed' | 'weak_password' }

/** Checks the request body and returns a clean copy (trimmed name, lower-case email). */
export function parseSignUpInput(body: unknown): ParsedSignUp {
  const { name, email, password } = (body ?? {}) as Record<string, unknown>
  if (typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string') {
    return { ok: false, error: 'Send a name, an email and a password.', code: 'validation_failed' }
  }

  const cleanName = name.trim()
  if (cleanName.length === 0 || cleanName.length > MAX_NAME_LENGTH) {
    return { ok: false, error: `Your name must be 1 to ${MAX_NAME_LENGTH} characters.`, code: 'validation_failed' }
  }

  const cleanEmail = email.trim().toLowerCase()
  if (cleanEmail.length > MAX_EMAIL_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return { ok: false, error: 'Please enter a valid email address.', code: 'validation_failed' }
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return { ok: false, error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`, code: 'weak_password' }
  }
  if (new TextEncoder().encode(password).length > MAX_PASSWORD_BYTES) {
    return { ok: false, error: 'Password is too long. Use 72 characters or fewer.', code: 'weak_password' }
  }

  return { ok: true, value: { name: cleanName, email: cleanEmail, password } }
}

/** The caller's IP address as the Supabase gateway reports it, or 'unknown'. */
export function clientIp(req: Request): string {
  // x-forwarded-for is "client, proxy1, proxy2": the first entry is the caller.
  const forwarded = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
  return forwarded || req.headers.get('x-real-ip')?.trim() || 'unknown'
}

/**
 * An HMAC of the IP address, so the database never stores the address itself. With a secret key
 * the hash can't be reversed by trying every possible address.
 */
export async function hashIp(ip: string, secret: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(ip))
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, '0')).join('')
}
