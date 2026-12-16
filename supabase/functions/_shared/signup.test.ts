import { describe, expect, it } from 'vitest'
import { clientIp, hashIp, parseSignUpInput } from './signup.ts'

describe('parseSignUpInput', () => {
  const valid = { name: '  Asha  ', email: '  Asha@Example.COM ', password: 'correct horse' }

  it('accepts a valid sign-up and cleans it', () => {
    expect(parseSignUpInput(valid)).toEqual({
      ok: true,
      value: { name: 'Asha', email: 'asha@example.com', password: 'correct horse' },
    })
  })

  it('never trims the password', () => {
    const result = parseSignUpInput({ ...valid, password: ' spaces  ' })
    expect(result.ok && result.value.password).toBe(' spaces  ')
  })

  it.each([null, 'text', {}, { name: 'A', email: 'a@b.co' }, { ...valid, password: 12345678 }])(
    'rejects a missing or mistyped field: %j',
    body => {
      expect(parseSignUpInput(body)).toMatchObject({ ok: false, code: 'validation_failed' })
    },
  )

  it('rejects an empty or too long name', () => {
    expect(parseSignUpInput({ ...valid, name: '   ' })).toMatchObject({ ok: false, code: 'validation_failed' })
    expect(parseSignUpInput({ ...valid, name: 'x'.repeat(61) })).toMatchObject({ ok: false, code: 'validation_failed' })
    expect(parseSignUpInput({ ...valid, name: 'x'.repeat(60) }).ok).toBe(true)
  })

  it.each(['plainaddress', 'a@b', 'a b@c.com', '@example.com', `${'x'.repeat(250)}@a.co`])('rejects the email %s', email => {
    expect(parseSignUpInput({ ...valid, email })).toMatchObject({ ok: false, code: 'validation_failed' })
  })

  it('rejects a password under 8 characters', () => {
    expect(parseSignUpInput({ ...valid, password: 'short12' })).toMatchObject({ ok: false, code: 'weak_password' })
    expect(parseSignUpInput({ ...valid, password: '12345678' }).ok).toBe(true)
  })

  it('rejects a password over 72 bytes, counting bytes rather than characters', () => {
    expect(parseSignUpInput({ ...valid, password: 'x'.repeat(72) }).ok).toBe(true)
    expect(parseSignUpInput({ ...valid, password: 'x'.repeat(73) })).toMatchObject({ ok: false, code: 'weak_password' })
    // 'é' is 2 bytes in UTF-8: 37 of them are 74 bytes.
    expect(parseSignUpInput({ ...valid, password: 'é'.repeat(37) })).toMatchObject({ ok: false, code: 'weak_password' })
  })
})

describe('clientIp', () => {
  const request = (headers: Record<string, string>) => new Request('https://example.com', { headers })

  it('takes the first address from x-forwarded-for', () => {
    expect(clientIp(request({ 'x-forwarded-for': '203.0.113.7, 10.0.0.1' }))).toBe('203.0.113.7')
  })

  it('falls back to x-real-ip, then to "unknown"', () => {
    expect(clientIp(request({ 'x-real-ip': '198.51.100.2' }))).toBe('198.51.100.2')
    expect(clientIp(request({}))).toBe('unknown')
  })
})

describe('hashIp', () => {
  it('is stable for the same address and secret, and hides the address', async () => {
    const first = await hashIp('203.0.113.7', 'secret-a')
    expect(first).toMatch(/^[0-9a-f]{64}$/)
    expect(first).not.toContain('203')
    expect(await hashIp('203.0.113.7', 'secret-a')).toBe(first)
  })

  it('changes with the address and with the secret', async () => {
    const base = await hashIp('203.0.113.7', 'secret-a')
    expect(await hashIp('203.0.113.8', 'secret-a')).not.toBe(base)
    expect(await hashIp('203.0.113.7', 'secret-b')).not.toBe(base)
  })
})
