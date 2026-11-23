import { readFileSync } from 'node:fs'
import { type Locator, type Page } from '@playwright/test'
import { expect, mockOff, onboard, OFF_PRODUCT, PASSWORD, signUp, test, uniqueEmail } from './helpers.ts'
import { mailLink } from './mailbox.ts'
import { audit, auditSheet, watchConsole } from './ux.ts'

/**
 * The journey: every feature of the app from registration on, in the order a person meets them.
 * smoke.spec.ts covers the happy paths of the main screens; this file covers the rest (account
 * handling, backups, nutrition details, progress, plan editing, settings, friends, legal pages,
 * animations, offline). The UX hooks (`ux.audit`, `ux.auditSheet`) measure the screen they stand
 * on in the project's own viewport and write findings next to the screenshots in docs/ux-audit;
 * ux-audit.spec.ts repeats the screens in every theme, language and width.
 */

const ux = (project: string) => ({ source: 'journey', project })

/** Fill the sign-in form and submit it. */
async function login(page: Page, email: string, password = PASSWORD) {
  await page.getByLabel('E-Mail').fill(email)
  await page.getByLabel('Passwort', { exact: true }).fill(password)
  await page.locator('form').getByRole('button', { name: 'Anmelden' }).click()
}

async function toast(page: Page, text: string | RegExp) {
  await expect(page.getByRole('status').filter({ hasText: text })).toBeVisible()
}

/** Click something that opens a window.confirm and accept it. */
async function accepting(page: Page, action: () => Promise<void>) {
  page.once('dialog', (d) => d.accept())
  await action()
}

const storedProfile = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('zyklus-v1') ?? '{}').state?.profile ?? null)

// ---------------------------------------------------------------------------------------------
// account
// ---------------------------------------------------------------------------------------------

test.describe('auth', () => {
  test('account: wrong password, sign out keeping and clearing the data', async ({ page }, info) => {
    const { email, password } = (await onboard(page))!
    await audit(page, 'heute', ux(info.project.name))

    await page.goto('/#/konto')
    await page.getByRole('button', { name: 'Abmelden' }).click()
    await auditSheet(page, 'abmelden', { ...ux(info.project.name), keepOpen: true })
    await page.getByRole('button', { name: 'Abmelden, Daten auf dem Gerät behalten' }).click()
    await expect(page.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible()
    // "keep" leaves the local copy on the device
    expect((await storedProfile(page))?.name).toBe('Testi')

    // a wrong password is refused with a message, not a crash
    await login(page, email, 'ein-ganz-anderes-passwort')
    await expect(page.getByRole('alert')).toHaveText('E-Mail oder Passwort ist falsch.')
    await login(page, email, password)
    // signing in lands on the page the person was on before
    await expect(page.getByRole('heading', { name: email })).toBeVisible()

    // "clear" removes it, and signing in again brings the account's data back from the server
    await page.goto('/#/konto')
    await page.getByRole('button', { name: 'Abmelden' }).click()
    await page.getByRole('button', { name: 'Abmelden und Daten vom Gerät entfernen' }).click()
    await expect(page.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible()
    expect(await storedProfile(page)).toBeNull()
    await login(page, email, password)
    await page.goto('/')
    await expect(page.getByRole('heading', { name: /Testi/ })).toBeVisible()
  })

  test('account: an unconfirmed address cannot sign in, the mail can be sent again', async ({ page }) => {
    const email = uniqueEmail('unverified')
    await page.goto('/')
    await page.getByRole('radio', { name: 'Registrieren' }).click()
    await page.getByLabel('E-Mail').fill(email)
    await page.getByLabel('Passwort', { exact: true }).fill(PASSWORD)
    await page.getByRole('checkbox').check()
    await page.getByRole('button', { name: 'Konto erstellen' }).click()
    await expect(page.getByRole('heading', { name: 'Schau in dein Postfach' })).toBeVisible()
    await expect(page.getByText(email)).toBeVisible()

    await page.getByRole('button', { name: 'Zurück zur Anmeldung' }).click()
    await login(page, email)
    await expect(page.getByRole('alert')).toContainText('Bitte bestätige zuerst deine E-Mail-Adresse')

    const since = Date.now()
    await page.getByRole('button', { name: 'Link erneut senden' }).click()
    await expect(page.getByRole('heading', { name: 'Schau in dein Postfach' })).toBeVisible()
    // the new mail carries a working link
    await page.goto(await mailLink(page, email, 'verify', since))
    await expect(page.getByRole('heading', { name: 'E-Mail bestätigt' })).toBeVisible()
    await page.getByRole('button', { name: 'Zur App' }).click()
    await expect(page.getByLabel('Wie dürfen wir dich nennen? (optional)')).toBeVisible()

    // a link that is not from a mail says so instead of hanging
    await page.goto('/#/konto/bestaetigen?token=gibt-es-nicht')
    await expect(page.getByRole('heading', { name: 'Das hat nicht geklappt' })).toBeVisible()
  })

  test('account: forgot password, reset link from the mail, new password works', async ({ page, browser }, info) => {
    const { email } = (await onboard(page))!
    await page.goto('/#/konto')
    await page.getByRole('button', { name: 'Abmelden' }).click()
    await page.getByRole('button', { name: 'Abmelden und Daten vom Gerät entfernen' }).click()

    const since = Date.now()
    await page.getByRole('button', { name: 'Passwort vergessen?' }).click()
    await page.getByRole('dialog').getByLabel('E-Mail').fill(email)
    await auditSheet(page, 'passwort-vergessen', { ...ux(info.project.name), keepOpen: true })
    await page.getByRole('button', { name: 'Link senden' }).click()
    await expect(page.getByRole('dialog').getByText(/eine Stunde gültig/)).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Okay' }).click()

    await page.goto(await mailLink(page, email, 'reset', since))
    await expect(page.getByRole('heading', { name: 'Neues Passwort' })).toBeVisible()
    await audit(page, 'konto-passwort', ux(info.project.name))
    const neu = 'ein-ganz-neues-passwort'
    await page.getByLabel('Neues Passwort (mind. 10 Zeichen)').fill(neu)
    await page.getByLabel('Wiederholen').fill('etwas-anderes-12345')
    await page.getByRole('button', { name: 'Passwort speichern' }).click()
    await expect(page.getByText('Die Passwörter stimmen nicht überein.')).toBeVisible()
    await page.getByLabel('Wiederholen').fill(neu)
    await page.getByRole('button', { name: 'Passwort speichern' }).click()
    // the reset signs the account in again and its data comes back
    await expect(page.getByRole('heading', { name: /Testi/ })).toBeVisible()

    // the old password is gone, the new one works on another device
    const other = await browser.newPage()
    await other.goto('/')
    await login(other, email)
    await expect(other.getByRole('alert')).toHaveText('E-Mail oder Passwort ist falsch.')
    await login(other, email, neu)
    await expect(other.getByRole('heading', { name: /Testi/ })).toBeVisible()
    await other.close()
  })

  test('account: change the password, export the data, delete the account', async ({ page, browser }, info) => {
    const { email, password } = (await onboard(page))!
    await page.goto('/#/konto')
    await audit(page, 'konto', ux(info.project.name))

    // change password: the current one must match
    await page.getByRole('button', { name: 'Passwort ändern' }).click()
    const sheet = page.getByRole('dialog', { name: 'Passwort ändern' })
    await sheet.getByLabel('Aktuelles Passwort').fill('nicht-mein-passwort')
    await sheet.getByLabel('Neues Passwort (mind. 10 Zeichen)').fill('noch-ein-neues-passwort')
    await sheet.getByRole('button', { name: 'Speichern' }).click()
    await expect(sheet.getByText('Das aktuelle Passwort stimmt nicht.')).toBeVisible()
    await auditSheet(page, 'passwort-aendern', { ...ux(info.project.name), keepOpen: true })
    await sheet.getByLabel('Aktuelles Passwort').fill(password)
    await sheet.getByRole('button', { name: 'Speichern' }).click()
    await toast(page, 'Passwort geändert. Andere Geräte wurden abgemeldet.')
    await expect(sheet).toBeHidden()

    // the account export is a JSON download with the account's data in it
    const download = page.waitForEvent('download')
    await page.getByRole('link', { name: /Meine Daten exportieren/ }).click()
    const file = await download
    expect(file.suggestedFilename()).toMatch(/\.json$/)
    const exported = JSON.parse(readFileSync((await file.path())!, 'utf8'))
    expect(JSON.stringify(exported)).toContain(email)
    expect(JSON.stringify(exported)).toContain('Testi')

    // the new password signs in on a second device, the old one does not
    const other = await browser.newPage()
    await other.goto('/')
    await login(other, email, password)
    await expect(other.getByRole('alert')).toHaveText('E-Mail oder Passwort ist falsch.')
    await login(other, email, 'noch-ein-neues-passwort')
    await expect(other.getByRole('heading', { name: /Testi/ })).toBeVisible()
    await other.close()

    // delete the account: wrong password refused, right one wipes the account and the device
    await page.getByRole('button', { name: 'Konto löschen' }).click()
    const del = page.getByRole('dialog', { name: 'Konto löschen' })
    await del.getByLabel('Passwort zur Bestätigung').fill('falsch-falsch-falsch')
    await del.getByRole('button', { name: 'Endgültig löschen' }).click()
    await expect(del.getByText('Das Passwort stimmt nicht.')).toBeVisible()
    await auditSheet(page, 'konto-loeschen', { ...ux(info.project.name), keepOpen: true })
    await del.getByLabel('Passwort zur Bestätigung').fill('noch-ein-neues-passwort')
    await del.getByRole('button', { name: 'Endgültig löschen' }).click()
    await expect(page.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible()
    expect(await storedProfile(page)).toBeNull()
    await login(page, email, 'noch-ein-neues-passwort')
    await expect(page.getByRole('alert')).toHaveText('E-Mail oder Passwort ist falsch.')
  })
})

// ---------------------------------------------------------------------------------------------
// backup and restore
// ---------------------------------------------------------------------------------------------

test('data: local backup, restoring a broken and a valid file', async ({ page }, info) => {
  await onboard(page)
  await page.goto('/#/fortschritt')
  await page.getByRole('radio', { name: 'Körper' }).click()

  // log a weight, take the backup, log a second weight
  const logWeight = async () => {
    await page.getByRole('button', { name: 'Eintragen', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByRole('dialog')).toBeHidden()
  }
  await logWeight()
  await expect(page.getByRole('button', { name: 'Eintrag löschen' })).toHaveCount(1)

  await page.goto('/#/einstellungen')
  await audit(page, 'einstellungen', ux(info.project.name))
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Sicherung herunterladen' }).click()
  const file = await download
  expect(file.suggestedFilename()).toMatch(/^zyklus-sicherung-\d{4}-\d{2}-\d{2}\.json$/)
  const backup = readFileSync((await file.path())!, 'utf8')
  expect(JSON.parse(backup).profile.name).toBe('Testi')

  await page.goto('/#/fortschritt')
  await page.getByRole('radio', { name: 'Körper' }).click()
  await accepting(page, () => page.getByRole('button', { name: 'Eintrag löschen' }).click())
  await expect(page.getByRole('button', { name: 'Eintrag löschen' })).toHaveCount(0)

  // a file that is not a backup is refused and changes nothing
  await page.goto('/#/einstellungen')
  const picker = page.locator('input[type="file"]')
  await picker.setInputFiles({ name: 'kaputt.json', mimeType: 'application/json', buffer: Buffer.from('das ist keine sicherung') })
  await toast(page, 'Datei ist keine gültige Sicherung')
  await picker.setInputFiles({ name: 'leer.json', mimeType: 'application/json', buffer: Buffer.from('{"foo": 1}') })
  await toast(page, 'Datei ist keine gültige Sicherung')
  expect((await storedProfile(page))?.name).toBe('Testi')

  // the valid one brings the logged weight back
  await picker.setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
  await toast(page, 'Sicherung wiederhergestellt')
  await page.goto('/#/fortschritt')
  await page.getByRole('radio', { name: 'Körper' }).click()
  await expect(page.getByRole('button', { name: 'Eintrag löschen' })).toHaveCount(1)
})

// ---------------------------------------------------------------------------------------------
// the rest of the journey is added below
// ---------------------------------------------------------------------------------------------
export type { Locator }
export { mockOff, OFF_PRODUCT, signUp, accepting }
