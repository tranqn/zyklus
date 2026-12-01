import { describe, expect, it } from 'vitest'
import { loadConfig } from './config.ts'

describe('config: rate limit overrides (end-to-end tests only)', () => {
  it('sets nothing without the variables, so the built-in limits apply', () => {
    expect(loadConfig({}).limits).toEqual({})
  })

  it('reads each override as a positive whole number', () => {
    const env = { LOGIN_IP_LIMIT: '1000', LOGIN_EMAIL_LIMIT: '900', FORGOT_IP_LIMIT: '800', RESEND_LIMIT: '700', PASSWORD_LIMIT: '600' }
    expect(loadConfig(env).limits).toEqual({ loginIp: 1000, loginEmail: 900, forgotIp: 800, resend: 700, password: 600 })
    expect(loadConfig({ RESEND_LIMIT: '50' }).limits).toEqual({ resend: 50 })
  })

  it('refuses a value that is not a positive whole number instead of disabling the limit', () => {
    for (const v of ['0', '-1', 'abc', '1.5', '']) expect(() => loadConfig({ LOGIN_IP_LIMIT: v }), v).toThrow(/LOGIN_IP_LIMIT/)
  })
})
