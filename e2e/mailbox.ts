import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'

/**
 * Registration no longer signs the account in: the confirmation link does. Without SMTP the API
 * writes every mail as one JSON line into its data directory (DATA_DIR=.e2e-data, see
 * playwright.config.ts), so a test can pick the link out of it the way a person picks it out of
 * their inbox: by reading the URL in the mail text, not by rebuilding it from a token.
 */
export type MailKind = 'verify' | 'reset'

const PATH: Record<MailKind, string> = { verify: '/#/konto/bestaetigen', reset: '/#/konto/passwort' }

interface Mail {
  at: number
  to: string
  subject: string
  text: string
}

function readMails(): Mail[] {
  return readFileSync('.e2e-data/mails.log', 'utf8')
    .trim()
    .split('\n')
    .map((line) => JSON.parse(line) as Mail)
}

/**
 * The newest link of this kind sent to the address, as a path the browser can visit (the origin of
 * the link is the API's APP_ORIGIN, which is the app under test). `since` (epoch ms) skips mails
 * that were sent earlier, so a second "resend" mail is not confused with the first.
 */
export async function mailLink(page: Page, email: string, kind: MailKind = 'verify', since = 0): Promise<string> {
  const want = email.trim().toLowerCase()
  for (let i = 0; i < 100; i++) {
    try {
      const mail = readMails()
        .reverse()
        .find((m) => m.to === want && m.at >= since && m.text.includes(PATH[kind]))
      // the URL in the body that points at the wanted page
      const url = mail && new RegExp(`https?://\\S*${PATH[kind]}\\S*`).exec(mail.text)?.[0]
      if (url) return url.slice(url.indexOf('/#/'))
    } catch {
      // the file does not exist yet, or a line is still half written
    }
    await page.waitForTimeout(100)
  }
  throw new Error(`no ${kind} mail for ${want} in .e2e-data/mails.log`)
}

export function confirmationLink(page: Page, email: string): Promise<string> {
  return mailLink(page, email, 'verify')
}

/** Follow the link from the mail; the account is signed in afterwards. */
export async function confirm(page: Page, email: string, toApp: string): Promise<void> {
  await page.goto(await confirmationLink(page, email))
  await page.getByRole('button', { name: toApp }).click()
}
