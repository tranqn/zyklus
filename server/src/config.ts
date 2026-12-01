export interface Config {
  port: number
  /** The only origin allowed to send state-changing requests, e.g. https://mci.quocnamtran.com */
  appOrigin: string
  dataDir: string
  /** Secure cookies need https; off only for local http development. */
  secureCookies: boolean
  smtp?: { host: string; port: number; secure: boolean; user?: string; pass?: string }
  mailFrom: string
  /** registrations per IP and hour (raised only for end-to-end tests) */
  registerLimit: number
  /**
   * Raised capacities of the auth rate limits, for end-to-end tests only (playwright.config.ts):
   * a parallel suite signs in far more often than a person. The windows stay as they are; a limit
   * not named here keeps its built-in value (app.ts).
   */
  limits?: Partial<Record<LimitName, number>>
}

export type LimitName = 'loginIp' | 'loginEmail' | 'forgotIp' | 'resend' | 'password'

const LIMIT_ENV: Record<LimitName, string> = {
  loginIp: 'LOGIN_IP_LIMIT',
  loginEmail: 'LOGIN_EMAIL_LIMIT',
  forgotIp: 'FORGOT_IP_LIMIT',
  resend: 'RESEND_LIMIT',
  password: 'PASSWORD_LIMIT',
}

/** `undefined` when unset; a value that is not a positive whole number stops the start. */
function positiveInt(key: string, raw: string | undefined): number | undefined {
  if (raw === undefined) return undefined
  const n = Number(raw)
  if (raw.trim() === '' || !Number.isInteger(n) || n < 1) throw new Error(`config: ${key} must be a positive whole number`)
  return n
}

/** Only the overrides that are set. */
function limitOverrides(env: Record<string, string | undefined>): Partial<Record<LimitName, number>> {
  const out: Partial<Record<LimitName, number>> = {}
  for (const [name, key] of Object.entries(LIMIT_ENV) as [LimitName, string][]) {
    const n = positiveInt(key, env[key])
    if (n !== undefined) out[name] = n
  }
  return out
}

export function loadConfig(env: Record<string, string | undefined> = process.env): Config {
  /*
   * Production refuses to start on a missing setting instead of falling back quietly.
   * Without APP_ORIGIN the cookie would ship without `Secure`, and without SMTP_HOST the dev
   * mailer takes over and prints whole verification and reset links, tokens included, to stdout
   * - which the json-file log driver then keeps on disk.
   */
  if (env.NODE_ENV === 'production') {
    const missing = (['APP_ORIGIN', 'SMTP_HOST', 'MAIL_FROM'] as const).filter((k) => !env[k])
    if (missing.length) throw new Error(`config: ${missing.join(', ')} must be set when NODE_ENV=production`)
    if (!env.APP_ORIGIN!.startsWith('https://')) throw new Error('config: APP_ORIGIN must be https in production')
    // The auth limit overrides exist for the end-to-end suite only; in production they would quietly widen brute-force windows.
    const overrides = Object.values(LIMIT_ENV).filter((k) => env[k] !== undefined)
    if (overrides.length) throw new Error(`config: ${overrides.join(', ')} must not be set when NODE_ENV=production`)
  }
  const appOrigin = env.APP_ORIGIN ?? 'http://localhost:5173'
  return {
    port: Number(env.PORT ?? 8080),
    appOrigin,
    dataDir: env.DATA_DIR ?? './data',
    secureCookies: appOrigin.startsWith('https://'),
    smtp: env.SMTP_HOST
      ? {
          host: env.SMTP_HOST,
          port: Number(env.SMTP_PORT ?? 587),
          secure: env.SMTP_SECURE === 'true',
          user: env.SMTP_USER || undefined,
          pass: env.SMTP_PASS || undefined,
        }
      : undefined,
    mailFrom: env.MAIL_FROM ?? 'Zyklus <noreply@localhost>',
    registerLimit: positiveInt('REGISTER_LIMIT_PER_HOUR', env.REGISTER_LIMIT_PER_HOUR) ?? 5,
    limits: limitOverrides(env),
  }
}
