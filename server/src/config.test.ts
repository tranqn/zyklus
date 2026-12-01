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

  it('refuses the overrides in production, where they would widen brute-force windows', () => {
    const prod = { NODE_ENV: 'production', APP_ORIGIN: 'https://example.test', SMTP_HOST: 'smtp.example.test', MAIL_FROM: 'Z <z@example.test>' }
    expect(() => loadConfig(prod)).not.toThrow()
    expect(() => loadConfig({ ...prod, LOGIN_EMAIL_LIMIT: '1000' })).toThrow(/LOGIN_EMAIL_LIMIT must not be set/)
  })

  it('checks the register limit the same way instead of turning it off on a typo', () => {
    expect(loadConfig({}).registerLimit).toBe(5)
    expect(loadConfig({ REGISTER_LIMIT_PER_HOUR: '1000' }).registerLimit).toBe(1000)
    expect(() => loadConfig({ REGISTER_LIMIT_PER_HOUR: '5/h' })).toThrow(/REGISTER_LIMIT_PER_HOUR/)
  })
})
