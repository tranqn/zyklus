import { readFileSync } from 'node:fs'
import { type Browser, type BrowserContext, type Page } from '@playwright/test'
import { expect, expectAnimation, mockOff, playsClips, onboard, OFF_PRODUCT, openAllPlanDays, ownAddress, PASSWORD, test, uniqueEmail } from './helpers.ts'
import { CLIP_VERSION } from '../src/domain/clipVersions.ts'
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

/**
 * Toasts are announced through a live region (role=status) that stays reachable while a sheet is
 * open, so a role query is the right way to see them (see the regression test about toasts).
 */
async function toast(page: Page, text: string | RegExp) {
  // each toast gets its own region for 5 s: the same message twice in a row leaves two of them
  await expect(page.getByRole('status').filter({ hasText: text }).last()).toBeVisible()
}

/** Click something that opens a window.confirm and accept it. */
async function accepting(page: Page, action: () => Promise<void>) {
  page.once('dialog', (d) => d.accept())
  await action()
}

/** the sign-in form's draft (tab, e-mail, consent) in sessionStorage; signing in in any way deletes it */
const authDraft = (page: Page) => page.evaluate(() => sessionStorage.getItem('zyklus-auth-draft'))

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
    await expect(page.getByRole('heading', { name: email })).toBeVisible()
    await page.goto('/#/')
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
    expect(await authDraft(page)).toContain(email)
    await page.goto(await mailLink(page, email, 'verify', since))
    await expect(page.getByRole('heading', { name: 'E-Mail bestätigt' })).toBeVisible()
    // confirming signs in, so the typed address is not kept for this tab any longer
    expect(await authDraft(page)).toBeNull()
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

    expect(await authDraft(page)).not.toBeNull()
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
    expect(await authDraft(page)).toBeNull()

    // the old password is gone, the new one works on another device
    const { page: other } = await anotherPhone(browser)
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
    const { page: other } = await anotherPhone(browser)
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

  // "delete all data" empties the device: logs, profile and plan, so the app starts over with onboarding
  await page.goto('/#/einstellungen')
  await accepting(page, () => page.getByRole('button', { name: 'Alle Daten löschen' }).click())
  await expect(page.getByLabel('Wie dürfen wir dich nennen? (optional)')).toBeVisible()
  expect(await storedProfile(page)).toBeFalsy()

  // (the backup restore after a wipe is covered by the regression test "restore after a wipe")
})

// ---------------------------------------------------------------------------------------------
// nutrition
// ---------------------------------------------------------------------------------------------

// No service worker here: WebKit does not hand page.route the requests of a page that has one, and
// the test answers Open Food Facts itself.
test.describe('nutrition with Open Food Facts', () => {
  test.use({ serviceWorkers: 'block' })

  test('nutrition: Open Food Facts search, barcode, own food, edit, delete, like yesterday, micronutrients', async ({ page }, info) => {
    test.setTimeout(Math.max(60_000, test.info().project.timeout))
    await onboard(page)
    await page.getByRole('link', { name: 'Ernährung' }).click()
    await audit(page, 'ernaehrung', ux(info.project.name))

    // the online search is a network call: first the failure, then the fixture
    await page.route('**/off/**', (route) => route.fulfill({ status: 503, body: 'down' }))
    await page.getByRole('button', { name: 'Zu Frühstück hinzufügen' }).click()
    const search = page.getByLabel('Lebensmittel suchen')
    const searchOnline = page.getByRole('button', { name: /^In Open Food Facts suchen/ })
    await search.fill('Testmüsli')
    await searchOnline.click()
    await expect(page.getByText('Online-Suche gerade nicht erreichbar.')).toBeVisible()
    await mockOff(page)
    await searchOnline.click()
    await auditSheet(page, 'essen-eintragen', { ...ux(info.project.name), keepOpen: true })
    const row = page.getByRole('dialog').getByRole('button', { name: /Testmüsli/ })
    await expect(row).toContainText('Testmarke')
    await row.click()
    // plausible values: no hint
    await expect(page.getByTestId('nutrition.add.grams')).toBeVisible()
    await expect(page.getByTestId('nutrition.add.check')).toHaveCount(0)
    await page.getByRole('button', { name: '1 Portion (40 g)' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Eintragen', exact: true }).click()
    await expect(page.getByText('Testmüsli (Testmarke)')).toBeVisible()

    // manual EAN lookup: a known product is found, an unknown code says so
    await page.getByRole('button', { name: 'Zu Mittagessen hinzufügen' }).click()
    await page.getByRole('radio', { name: 'Scan' }).click()
    await page.getByLabel('Barcode').fill('1234567890123')
    await page.getByRole('button', { name: 'Suchen', exact: true }).click()
    await expect(page.getByText(/Produkt 1234567890123 nicht gefunden/)).toBeVisible()
    await page.getByLabel('Barcode').fill(OFF_PRODUCT.code)
    await page.getByRole('button', { name: 'Suchen', exact: true }).click()
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Testmüsli' })).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Eintragen', exact: true }).click()

    // own food, per 100 g
    await page.getByRole('button', { name: 'Zu Abendessen hinzufügen' }).click()
    await page.getByRole('radio', { name: 'Eigenes' }).click()
    const dialog = page.getByRole('dialog')
    await dialog.getByLabel('Name', { exact: true }).fill('Omas Linsensuppe')
    await dialog.getByLabel('Kilokalorien pro 100 g').fill('90')
    await dialog.getByLabel('Protein pro 100 g').fill('5,5')
    await dialog.getByLabel('Kohlenhydrate pro 100 g').fill('12')
    await dialog.getByLabel('Fett pro 100 g').fill('1,5')
    await dialog.getByLabel('Portionsgröße').fill('300')
    await dialog.getByRole('button', { name: 'Speichern und eintragen' }).click()
    await dialog.getByRole('button', { name: '1 Portion (300 g)' }).click()
    await dialog.getByRole('button', { name: 'Eintragen', exact: true }).click()
    await expect(page.getByRole('button', { name: /Omas Linsensuppe/ })).toBeVisible()

    // micronutrients: two of the three entries come from Open Food Facts with iron and potassium
    const micro = page.getByRole('heading', { name: 'Mikronährstoffe' }).locator('..').locator('..')
    await expect(micro.getByText(/Aus 2 von 3 Einträgen/)).toBeVisible()
    await micro.getByRole('button', { name: 'Anzeigen' }).click()
    // 2 x 40 g at 4 mg iron and 400 mg potassium per 100 g
    await expect(page.getByText('Eisen', { exact: true }).locator('..')).toContainText('3,2 mg')
    await expect(page.getByText('Kalium', { exact: true }).locator('..')).toContainText('320 mg')
    await audit(page, 'ernaehrung-mikro', ux(info.project.name))

    // edit an entry: the amount, then delete it
    await page.getByRole('button', { name: /Omas Linsensuppe/ }).click()
    await page.getByLabel('Menge in Gramm').fill('150')
    await expect(page.getByRole('dialog').getByText(/135 kcal/)).toBeVisible()
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
    await expect(page.getByRole('button', { name: /Omas Linsensuppe/ })).toContainText('150 g')
    await page.getByRole('button', { name: /Omas Linsensuppe/ }).click()
    await auditSheet(page, 'eintrag-bearbeiten', { ...ux(info.project.name), keepOpen: true })
    await page.getByRole('dialog').getByRole('button', { name: 'Löschen' }).click()
    await expect(page.getByRole('button', { name: /Omas Linsensuppe/ })).toHaveCount(0)

    // "like yesterday": a meal of the day before is copied into today
    await page.getByRole('button', { name: 'Vorheriger Tag' }).click()
    await page.getByRole('button', { name: 'Zu Snacks hinzufügen' }).click()
    await page.getByRole('radio', { name: 'Text', exact: true }).click()
    await page.getByLabel('Mahlzeit als Text').fill('250g Skyr')
    await page.getByRole('button', { name: '1 Lebensmittel eintragen' }).click()
    await expect(page.getByRole('button', { name: /^Skyr natur/ })).toBeVisible()
    await page.getByRole('button', { name: 'Nächster Tag' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Heute' })).toBeVisible()
    await page.getByRole('button', { name: /^Wie gestern/ }).click()
    await toast(page, '1 Eintrag von gestern übernommen')
    await expect(page.getByRole('button', { name: /^Skyr natur/ })).toBeVisible()
  })

  test('nutrition: implausible Open Food Facts values are flagged, the saved copy is corrected, new logs use the correction', async ({ page }) => {
    // recorded search hit and product 4306188393818 "Schoko Capuccino": 1 kcal per 100 g for a 500 g powder
    const hit = JSON.parse(readFileSync('src/domain/__tests__/fixtures/off/search-schoko-capuccino.json', 'utf8')).hits[0]
    const product = JSON.parse(readFileSync('src/domain/__tests__/fixtures/off/product-4306188393818-schoko-capuccino.json', 'utf8'))
    await onboard(page)
    await page.getByRole('link', { name: 'Ernährung' }).click()
    await page.route('**/off/**', (route) => route.fulfill({ json: { hits: [hit, OFF_PRODUCT] } }))
    await page.route('https://world.openfoodfacts.org/**', (route) => route.fulfill({ json: product }))
    const dialog = page.getByRole('dialog')

    // search: the row and the amount dialog say the values do not add up; logged anyway, 50 g = 1 kcal
    await page.getByRole('button', { name: 'Zu Frühstück hinzufügen' }).click()
    await page.getByLabel('Lebensmittel suchen').fill('Schoko Capuccino')
    await page.getByRole('button', { name: /^In Open Food Facts suchen/ }).click()
    const suspicious = dialog.getByRole('button', { name: /Schoko Capuccino/ })
    await expect(suspicious).toContainText('Nährwerte prüfen')
    await expect(dialog.getByRole('button', { name: /Testmüsli/ })).not.toContainText('Nährwerte prüfen')
    await suspicious.click()
    await expect(dialog.getByTestId('nutrition.add.check')).toContainText('nur 1 kcal pro 100 g')
    await dialog.getByRole('button', { name: '50 g', exact: true }).click()
    await dialog.getByTestId('nutrition.add.confirm').click()
    const first = page.getByTestId('nutrition.entry').filter({ hasText: 'Schoko Capuccino' })
    await expect(first).toHaveCount(1)
    await expect(first).toContainText('50 g')

    // the saved copy in "Eigenes": edit it, the hint follows the values live
    await page.getByRole('button', { name: 'Zu Frühstück hinzufügen' }).click()
    await page.getByRole('radio', { name: 'Eigenes' }).click()
    const item = dialog.getByTestId('nutrition.custom.item').filter({ hasText: 'Schoko Capuccino' })
    await expect(item).toContainText('Nährwerte prüfen')
    await item.getByTestId('nutrition.custom.edit').click()
    const check = dialog.getByTestId('nutrition.custom.check')
    await expect(check).toContainText('nur 1 kcal pro 100 g')
    await expect(dialog.getByText(/Schon eingetragene Mahlzeiten ändern sich dadurch nicht/)).toBeVisible()
    await dialog.getByTestId('nutrition.custom.kcal').fill('380')
    await expect(check).toContainText('etwa 2 kcal')
    await dialog.getByTestId('nutrition.custom.protein').fill('6')
    await dialog.getByTestId('nutrition.custom.carbs').fill('70')
    await dialog.getByTestId('nutrition.custom.fat').fill('8')
    await expect(check).toHaveCount(0)
    await dialog.getByTestId('nutrition.custom.save').click()
    await expect(item).toContainText('380 kcal')
    await expect(item).not.toContainText('Nährwerte prüfen')

    // a new log uses the corrected values, the earlier entry keeps its own
    await page.getByRole('radio', { name: 'Suche' }).click()
    await page.getByLabel('Lebensmittel suchen').fill('Schoko Cap')
    await dialog.getByRole('button', { name: /Schoko Capuccino/ }).first().click()
    await expect(dialog.getByTestId('nutrition.add.check')).toHaveCount(0)
    await dialog.getByRole('button', { name: '100 g', exact: true }).click()
    await dialog.getByTestId('nutrition.add.confirm').click()
    const entries = page.getByTestId('nutrition.entry').filter({ hasText: 'Schoko Capuccino' })
    await expect(entries).toHaveCount(2)
    // the kcal column of each row
    await expect(entries.filter({ hasText: '100 g' }).locator('.tabular-nums')).toHaveText('380')
    await expect(entries.filter({ hasText: '50 g' }).locator('.tabular-nums')).toHaveText('1')
  })
})

// ---------------------------------------------------------------------------------------------
// progress
// ---------------------------------------------------------------------------------------------

test('progress: weight, measurements, strength, calendar, history, body map, meso review', async ({ page }, info) => {
  test.setTimeout(Math.max(60_000, test.info().project.timeout))
  await onboard(page)

  // one finished workout with a test set gives the strength, history and review screens something to show
  await page.getByRole('button', { name: 'Training starten', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Training starten' }).click()
  const first = page.locator('[data-slot="card"]').first()
  await first.getByLabel('Gewicht Satz T').fill('60')
  await first.getByLabel('Wiederholungen Satz T').fill('10')
  await first.getByRole('button', { name: 'Satz T abhaken' }).click()
  await page.getByRole('button', { name: 'Fertig' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  await page.getByRole('dialog').filter({ hasText: 'Deine Flamme brennt' }).getByRole('button', { name: 'Weiter' }).click()

  await page.getByRole('link', { name: 'Fortschritt' }).click()
  await expect(page.getByText('Trainings gesamt')).toBeVisible()
  await audit(page, 'fortschritt', ux(info.project.name))

  // calendar: back one month and forward again, the forward button stops at the current month
  const next = page.getByRole('button', { name: 'Nächster Monat' })
  await expect(next).toBeDisabled()
  await page.getByRole('button', { name: 'Vorheriger Monat' }).click()
  await expect(next).toBeEnabled()
  await next.click()
  await expect(next).toBeDisabled()

  // body map: one muscle is selected at a time
  const figure = page.getByRole('group', { name: 'Körpergrafik der trainierten Muskeln' })
  // (CSS locators: a role locator finds nothing while the sheet hides the page from assistive technology)
  const pressed = page.locator('svg.bodymap [aria-pressed="true"]')
  await expect(pressed).toHaveCount(0)
  // by keyboard: the centre of a muscle's box can lie on a neighbouring shape, which a pointer would hit
  const pick = async (name: RegExp) => {
    await figure.getByRole('button', { name }).first().focus()
    await page.keyboard.press('Enter')
  }
  await pick(/^Brust:/)
  await expect(page.getByRole('dialog', { name: 'Brust' })).toBeVisible()
  // exactly one muscle is marked while its sheet is open ...
  await expect(pressed).toHaveCount(1)
  await expect(page.locator('svg.bodymap [aria-label^="Brust:"]')).toHaveAttribute('aria-pressed', 'true')
  await auditSheet(page, 'muskel', { ...ux(info.project.name), keepOpen: true })
  await page.getByRole('button', { name: 'Schließen' }).click()
  // ... and the mark goes with the sheet
  await expect(pressed).toHaveCount(0)
  await pick(/^Rücken:/)
  await expect(page.getByRole('dialog', { name: 'Rücken' })).toBeVisible()
  await expect(pressed).toHaveCount(1)
  await expect(page.locator('svg.bodymap [aria-label^="Brust:"]')).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('button', { name: 'Schließen' }).click()
  // the week can be paged and the list below the figure opens the same sheet
  await page.getByRole('button', { name: 'Vorherige Woche' }).click()
  await expect(page.getByRole('button', { name: 'Nächste Woche' })).toBeEnabled()
  await page.getByRole('button', { name: 'Nächste Woche' }).click()

  // strength tab: the exercise of the test set with its estimated maximum
  await page.getByRole('radio', { name: 'Kraft' }).click()
  await expect(page.getByText('Geschätztes Maximum (1RM)')).toBeVisible()
  await expect(page.getByLabel('Übung wählen')).toBeVisible()
  await audit(page, 'fortschritt-kraft', ux(info.project.name))

  // body tab: weight sheet, measurements
  await page.getByRole('radio', { name: 'Körper' }).click()
  await page.getByRole('button', { name: 'Eintragen', exact: true }).click()
  await page.getByRole('button', { name: 'Gewicht erhöhen' }).click()
  await auditSheet(page, 'gewicht', { ...ux(info.project.name), keepOpen: true })
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByRole('button', { name: 'Eintrag löschen' })).toHaveCount(1)
  await page.getByRole('button', { name: 'Messen' }).click()
  await page.getByLabel('Taille (cm)').fill('82,5')
  await page.getByLabel('Körperfett (%)').fill('18')
  await auditSheet(page, 'koerpermasse', { ...ux(info.project.name), keepOpen: true })
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  await toast(page, 'Maße gespeichert')
  // one reading is a number, not yet a chart (that needs two)
  await expect(page.getByRole('button', { name: /Taille.*82,5/ })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: /Körperfett.*18/ }).click()
  await expect(page.getByRole('button', { name: /Körperfett.*18/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Noch zu wenige Daten für ein Diagramm.').first()).toBeVisible()
  await audit(page, 'fortschritt-koerper', ux(info.project.name))
  await accepting(page, () => page.getByRole('button', { name: 'Eintrag löschen' }).click())
  await expect(page.getByRole('button', { name: 'Eintrag löschen' })).toHaveCount(0)

  // meso review (/zyklus): the numbers of the cycle, then the next one starts
  await page.goto('/#/zyklus')
  await expect(page.getByRole('heading', { name: 'Mesozyklus 1' })).toBeVisible()
  await audit(page, 'zyklus', ux(info.project.name))

  // history: open the workout, delete it
  await page.goto('/#/fortschritt')
  await page.getByRole('radio', { name: 'Verlauf' }).click()
  await page.getByRole('button', { name: /Ganzkörper A/ }).click()
  await auditSheet(page, 'training-detail', { ...ux(info.project.name), keepOpen: true })
  await accepting(page, () => page.getByRole('dialog').getByRole('button', { name: 'Training löschen' }).click())
  await expect(page.getByText('Noch keine Trainings gespeichert.')).toBeVisible()

  await page.goto('/#/zyklus')
  await page.getByRole('button', { name: 'Nächsten Zyklus starten' }).click()
  await toast(page, 'Mesozyklus 2 gestartet')
})

// ---------------------------------------------------------------------------------------------
// plan and workout
// ---------------------------------------------------------------------------------------------

test('plan: slot editor, add from the library, own exercise, exclude, regenerate', async ({ page }, info) => {
  test.setTimeout(Math.max(60_000, test.info().project.timeout))
  await onboard(page)
  await page.getByRole('link', { name: 'Plan' }).click()
  await audit(page, 'plan', ux(info.project.name))

  // (CSS locators: with a sheet open the page behind it is hidden from role queries)
  const day = page.locator('[data-slot="card"]').filter({ has: page.locator('h2', { hasText: 'Ganzkörper A' }) })
  // the day cards are closed until opened
  await expect(day.locator('.list-row')).toHaveCount(0)
  await day.getByTestId('plan.day.toggle').click()
  const slots = day.locator('.list-row')
  const names = () => day.locator('.list-row button > div:first-child').allInnerTexts()
  const before = await names()

  // the slot editor: sets, order, replacement
  await slots.first().locator('button').first().click()
  const sheet = page.getByRole('dialog')
  const setsOf = async () => Number(/(\d+) ×/.exec(await slots.first().innerText())?.[1])
  const sets = await setsOf()
  await sheet.getByRole('button', { name: 'Sätze erhöhen' }).click()
  await sheet.getByRole('button', { name: 'Satzpause erhöhen' }).click()
  await auditSheet(page, 'slot-editor', { ...ux(info.project.name), keepOpen: true })
  await sheet.getByLabel('Übung ersetzen').selectOption({ index: 1 })
  await toast(page, 'Übung ersetzt')
  await sheet.getByRole('button', { name: 'Nach unten' }).click()
  await page.keyboard.press('Escape')
  await expect(sheet).toBeHidden()
  const after = await names()
  expect(after[0]).toBe(before[1])
  expect(Number(/(\d+) ×/.exec(await slots.nth(1).innerText())?.[1])).toBe(sets + 1)

  // exclude it from future plans and take it out of this day
  await slots.nth(1).locator('button').first().click()
  await sheet.getByRole('button', { name: 'Übung künftig ausschließen' }).click()
  await toast(page, 'Wird bei neuen Plänen nicht mehr verwendet')
  // a second tap does not store it twice (one chip in the settings below)
  await sheet.getByRole('button', { name: 'Übung künftig ausschließen' }).click()
  await sheet.getByRole('button', { name: 'Aus dieser Einheit entfernen' }).click()
  await expect(sheet).toBeHidden()
  await expect(slots).toHaveCount(before.length - 1)

  // the library: search and add
  await day.getByRole('button', { name: 'Übung hinzufügen' }).click()
  await sheet.getByLabel('Übung suchen').fill('Bizeps')
  await auditSheet(page, 'uebung-hinzufuegen', { ...ux(info.project.name), keepOpen: true })
  await sheet.locator('.list-row').first().click()
  await toast(page, /hinzugefügt$/)
  await expect(slots).toHaveCount(before.length)

  // an own exercise
  await day.getByRole('button', { name: 'Übung hinzufügen' }).click()
  await sheet.getByRole('button', { name: 'Eigene Übung anlegen' }).click()
  await expect(sheet.getByRole('button', { name: 'Anlegen' })).toBeDisabled()
  await sheet.getByLabel('Name').fill('Kabel-Crossover tief')
  await auditSheet(page, 'eigene-uebung', { ...ux(info.project.name), keepOpen: true })
  await sheet.getByRole('button', { name: 'Anlegen' }).click()
  await toast(page, 'Kabel-Crossover tief hinzugefügt')
  await expect(day.getByText('Kabel-Crossover tief')).toBeVisible()

  // the excluded exercise is listed in the settings and can be allowed again
  await page.goto('/#/einstellungen')
  await expect(page.getByText('Ausgeschlossene Übungen')).toBeVisible()
  // the exercise that was excluded is the one that replaced the first, now second
  const chip = page.getByRole('button', { name: after[1].trim() })
  await expect(chip).toHaveCount(1)
  await chip.click()
  await expect(page.getByText('Ausgeschlossene Übungen')).toHaveCount(0)

  // regenerate the plan from the profile
  await page.goto('/#/plan')
  await accepting(page, () => page.getByRole('button', { name: 'Neu erstellen' }).click())
  await toast(page, 'Plan neu erstellt')
})

test('workout: swap an exercise, remove a set, rest timer, discard', async ({ page }, info) => {
  test.setTimeout(Math.max(60_000, test.info().project.timeout))
  const errors = watchConsole(page)
  await onboard(page)
  await page.getByRole('button', { name: 'Training starten', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Training starten' }).click()
  await expect(page).toHaveURL(/#\/training/)

  // swap the first exercise for an alternative of the same movement pattern
  const card = () => page.locator('[data-slot="card"]').first()
  // the URL changes before the training cards replace the cards of "Heute" ("Diese Woche"): wait for a swap button first
  await expect(card().getByRole('button', { name: / tauschen$/ })).toBeVisible()
  const name = (await card().getByRole('heading', { level: 3 }).innerText()).trim()
  await card().getByRole('button', { name: `${name} tauschen` }).click()
  await expect(page.getByRole('dialog', { name: 'Übung tauschen' })).toBeVisible()
  await auditSheet(page, 'uebung-tauschen', { ...ux(info.project.name), keepOpen: true })
  await page.getByRole('dialog').locator('.list-row').first().click()
  await toast(page, /^Getauscht:/)
  expect((await card().getByRole('heading', { level: 3 }).innerText()).trim()).not.toBe(name)

  // a set can be taken out of the exercise
  const checks = card().getByRole('button', { name: /abhaken$/ })
  const sets = await checks.count()
  await accepting(page, () => card().getByRole('button', { name: /^Satz \d entfernen$/ }).last().click())
  await expect(checks).toHaveCount(sets - 1)

  // the exercise info opens from the card
  await card().locator('button', { has: page.getByRole('heading', { level: 3 }) }).click()
  await auditSheet(page, 'uebung-info', { ...ux(info.project.name) })

  // rest timer: ticks, plus and minus 15 s, skip
  await card().getByLabel('Gewicht Satz T').fill('60')
  await card().getByLabel('Wiederholungen Satz T').fill('10')
  await card().getByRole('button', { name: 'Satz T abhaken' }).click()
  const timer = page.getByTestId('workout.timer')
  await expect(timer).toBeVisible()
  const seconds = async () => {
    const [m, s] = (await timer.locator('.t').innerText()).split(':').map(Number)
    return m * 60 + s
  }
  const start = await seconds()
  await page.getByRole('button', { name: '15 Sekunden mehr' }).click()
  await expect.poll(seconds).toBeGreaterThan(start + 8)
  const plus = await seconds()
  await page.getByRole('button', { name: '15 Sekunden weniger' }).click()
  await expect.poll(seconds).toBeLessThan(plus - 8)
  await audit(page, 'training', { ...ux(info.project.name), console: errors })
  await page.getByRole('button', { name: 'Pause überspringen' }).click()
  await expect(timer).toBeHidden()

  // discarding throws the workout away and returns to "Heute"
  await accepting(page, () => page.getByRole('button', { name: 'Training verwerfen' }).click())
  await expect(page.getByRole('button', { name: 'Training starten', exact: true })).toBeVisible()
  await expect(page).toHaveURL(/#\/$/)
  await page.reload()
  await expect(page.getByRole('button', { name: 'Training starten', exact: true })).toBeVisible()
})

// ---------------------------------------------------------------------------------------------
// more: mode, knowledge, settings
// ---------------------------------------------------------------------------------------------

test('more: vacation and sick mode, knowledge page, every setting', async ({ page }, info) => {
  test.setTimeout(Math.max(90_000, test.info().project.timeout))
  await onboard(page)
  const settings = () => page.evaluate(() => JSON.parse(localStorage.getItem('zyklus-v1') ?? '{}').state)

  await page.getByRole('link', { name: 'Mehr' }).click()
  await audit(page, 'mehr', ux(info.project.name))

  // mode
  await page.getByRole('link', { name: /Urlaubs- und Krankheitsmodus/ }).click()
  await audit(page, 'modus', ux(info.project.name))
  await page.getByRole('button', { name: /Urlaubsmodus/ }).click()
  await toast(page, 'Pause-Modus aktiv')
  await expect(page.getByRole('button', { name: /Urlaubsmodus/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText(/^Aktiv seit/)).toBeVisible()
  expect((await settings()).settings.mode).toBe('urlaub')
  await page.getByRole('button', { name: /Krankheitsmodus/ }).click()
  await expect(page.getByRole('button', { name: /Krankheitsmodus/ })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/#/')
  await expect(page.getByText('Krankheitsmodus aktiv')).toBeVisible()
  await expect(page.getByText('Dein Plan und deine Serie sind pausiert.')).toBeVisible()
  await audit(page, 'heute-pause', ux(info.project.name))
  // the crystal ball stays with its animation; a tap only plays or pauses it, nothing starts
  const ball = page.getByTestId('today.ball')
  await expect(ball).toBeVisible()
  await expect(ball).not.toHaveAttribute('aria-disabled', /./)
  await expect(ball).toHaveAttribute('aria-label', /^Animation abspielen: \S/)
  await expect(page.getByTestId('today.start')).toBeDisabled()
  await ball.click()
  await expect(ball).toHaveAttribute('aria-pressed', 'false')
  await expect(ball).toHaveAttribute('aria-label', /^Animation anhalten: \S/)
  await expect(page.getByTestId('checkin')).toHaveCount(0)
  await page.getByRole('button', { name: 'Beenden' }).click()
  await expect(page.getByText('Krankheitsmodus aktiv')).toHaveCount(0)
  expect((await settings()).settings.mode).toBe('normal')
  await page.goto('/#/modus')
  await page.getByRole('button', { name: /Urlaubsmodus/ }).click()
  await page.getByRole('button', { name: /Normales Training/ }).click()
  await toast(page, 'Willkommen zurück!')
  expect((await settings()).settings.mode).toBe('normal')

  // knowledge
  await page.goto('/#/wissen')
  await expect(page.getByRole('heading', { name: 'So funktioniert Zyklus' })).toBeVisible()
  await expect(page.locator('main h3')).toHaveCount(8)
  await expect(page.getByText(/ersetzt keine medizinische Beratung/).last()).toBeVisible()
  await audit(page, 'wissen', ux(info.project.name))

  // settings: training
  await page.goto('/#/einstellungen')
  await page.locator('#goal').selectOption('fettabbau')
  await expect(page.getByText('Plan jetzt neu erstellen?')).toBeVisible()
  await page.getByRole('button', { name: 'Später' }).click()
  await page.locator('#level').selectOption('fortgeschritten')
  const days = page.locator('.week-strip button')
  const pressedDays = () => days.evaluateAll((els) => els.filter((e) => e.getAttribute('aria-pressed') === 'true').length)
  const n = await pressedDays()
  await days.evaluateAll((els) => (els.find((e) => e.getAttribute('aria-pressed') === 'false') as HTMLElement).click())
  await expect.poll(pressedDays).toBe(n + 1)
  await expect(page.getByText(`Trainingstage (${n + 1} pro Woche)`)).toBeVisible()
  await page.getByRole('button', { name: 'Trainingsdauer erhöhen' }).click()
  await page.getByRole('radio', { name: 'Zuhause' }).click()
  await expect(page.getByRole('button', { name: 'Kurzhantel' })).toHaveAttribute('aria-pressed', 'true')
  await page.getByRole('button', { name: 'Kurzhantel' }).click()
  await expect(page.getByRole('button', { name: 'Kurzhantel' })).toHaveAttribute('aria-pressed', 'false')
  await page.getByRole('radio', { name: 'Studio' }).click()
  // body and nutrition
  await page.getByRole('button', { name: 'Alter erhöhen' }).click()
  await page.getByRole('button', { name: 'Größe erhöhen' }).click()
  await page.locator('#act').selectOption({ index: 2 })
  await page.locator('#kcal').fill('2400')
  await expect(page.getByText(/Dein Ziel: 2\.400 kcal/)).toBeVisible()
  const state = (await settings()).profile
  expect(state.goal).toBe('fettabbau')
  expect(state.level).toBe('fortgeschritten')
  expect(state.sessionMinutes).toBeGreaterThan(60)

  // app: the toggles, theme, language
  const toggles: [string, string][] = [
    ['Aufwärmsätze vorschlagen', 'warmupSets'],
    ['Ton am Ende der Satzpause', 'restTimerSound'],
    ['Vibration am Ende der Satzpause', 'restTimerVibrate'],
  ]
  for (const [label, key] of toggles) {
    const sw = page.getByRole('switch', { name: label })
    const was = (await settings()).settings[key]
    await sw.click()
    expect((await settings()).settings[key]).toBe(!was)
    await expect(sw).toBeChecked({ checked: !was })
  }

  for (const [label, theme] of [['Dunkel', 'dark'], ['Hell', 'light']] as const) {
    await page.getByRole('radio', { name: label }).click()
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
    expect(await page.evaluate(() => localStorage.getItem('zyklus-theme'))).toBe(theme)
    await audit(page, 'einstellungen', ux(info.project.name))
  }
  await page.getByRole('radio', { name: 'System' }).click()
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/)

  // colour theme (Farbwelt): stored on the device, survives a reload, Aurora removes the attribute
  for (const palette of ['spielplatz', 'glut', 'rubin'] as const) {
    await page.getByTestId(`settings.palette.${palette}`).click()
    await expect(page.locator('html')).toHaveAttribute('data-palette', palette)
    await expect(page.getByTestId(`settings.palette.${palette}`)).toHaveAttribute('aria-pressed', 'true')
    await audit(page, 'einstellungen', ux(info.project.name))
  }
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-palette', 'rubin')
  await expect(page.getByTestId('settings.palette.rubin')).toHaveAttribute('aria-pressed', 'true')
  await page.getByTestId('settings.palette.aurora').click()
  await expect(page.locator('html')).not.toHaveAttribute('data-palette', /.+/)

  await page.getByRole('radio', { name: 'English' }).click()
  await expect(page.getByRole('heading', { name: 'Settings' })).toBeVisible()
  await page.getByRole('radio', { name: 'Deutsch' }).click()
  await expect(page.getByRole('heading', { name: 'Einstellungen' })).toBeVisible()

  // the kcal goal reaches the diary
  await page.getByRole('link', { name: 'Ernährung' }).click().catch(() => undefined)
  await page.goto('/#/ernaehrung')
  await expect(page.getByText('2.400 kcal', { exact: true })).toBeVisible()
})

// ---------------------------------------------------------------------------------------------
// friends and challenges
// ---------------------------------------------------------------------------------------------

/** navigator.share records what it was given, instead of opening a native sheet that a test cannot see. */
async function stubShare(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __shared: { text: string; url: string }[] }
    w.__shared = []
    Object.defineProperty(navigator, 'share', { configurable: true, value: async (d: { text: string; url: string }) => void w.__shared.push(d) })
  })
}
/** the link of the latest share: from the native sheet's call, or from the clipboard */
const lastLink = (page: Page) =>
  page.evaluate(() => {
    const w = window as unknown as { __shared: { url: string }[]; __copied?: string }
    return w.__shared.at(-1)?.url ?? /https?:\/\/\S+$/.exec(w.__copied ?? '')?.[0] ?? ''
  })
const shared = (page: Page) => page.evaluate(() => (window as unknown as { __shared: { text: string; url: string }[] }).__shared)

/** another person on another phone: a context of its own with its own address for the rate limits */
async function anotherPhone(browser: Browser): Promise<{ page: Page; context: BrowserContext }> {
  const context = await browser.newContext(test.info().project.use)
  await ownAddress(context)
  return { context, page: await context.newPage() }
}

test('friends: invite link, name card, enter a code, remove, challenges, join by link, replay after sign-in', async ({ page: a, browser }, info) => {
  test.setTimeout(Math.max(120_000, test.info().project.timeout))
  await stubShare(a)
  await onboard(a)
  await a.goto('/#/freunde')
  const code = (await a.getByText(/^[A-Z2-9]{8}$/).textContent())!
  await audit(a, 'freunde', ux(info.project.name))

  // sharing: the native sheet gets the link, without one the link is copied
  await a.getByRole('button', { name: 'Link teilen' }).click()
  await expect.poll(async () => (await shared(a)).length).toBe(1)
  expect((await shared(a))[0].url).toBe(`${new URL(a.url()).origin}/#/einladung/${code}`)
  await a.evaluate(() => {
    const w = window as unknown as { __copied?: string }
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async (t: string) => void (w.__copied = t) } })
  })
  await a.getByRole('button', { name: 'Link teilen' }).click()
  await toast(a, 'Link kopiert')
  expect(await a.evaluate(() => (window as unknown as { __copied: string }).__copied)).toContain(`#/einladung/${code}`)

  // an own invitation says so
  await a.goto(`/#/einladung/${code}`)
  await expect(a.getByText('Das ist deine eigene Einladung.')).toBeVisible()
  await a.goto('/#/freunde')

  // B signs up without a name: the friends page asks for one
  const { page: b, context: bContext } = await anotherPhone(browser)
  await onboard(b, true, '')
  await b.goto('/#/freunde')
  await expect(b.getByText('Wie sollen dich Freunde sehen?')).toBeVisible()
  await expect(b.getByRole('button', { name: 'Speichern' })).toBeDisabled()
  await audit(b, 'freunde-namenskarte', ux(info.project.name))
  await b.getByLabel('Dein Name').fill('Bea')
  await b.getByRole('button', { name: 'Speichern' }).click()
  await expect(b.getByText('Wie sollen dich Freunde sehen?')).toHaveCount(0)

  // A rotates the link: the old one stops working
  await expect(a.getByText(code)).toBeVisible()
  await accepting(a, () => a.getByRole('button', { name: 'Neuen Link erzeugen' }).click())
  await toast(a, 'Neuer Link erzeugt')
  await expect(a.getByText(code)).toHaveCount(0)
  const fresh = (await a.getByText(/^[A-Z2-9]{8}$/).textContent())!
  expect(fresh).not.toBe(code)
  await b.goto(`/#/einladung/${code}`)
  await expect(b.getByText('Diese Einladung gibt es nicht (mehr).')).toBeVisible()
  await b.goto('/#/freunde')

  // B types the new code into the form (lower case, with spaces) and accepts
  await b.getByLabel('Code von einem Freund').fill(` ${fresh.toLowerCase()} `)
  await b.getByRole('button', { name: 'Öffnen' }).click()
  await expect(b.getByText('Testi lädt dich ein.')).toBeVisible()
  await audit(b, 'einladung', ux(info.project.name))
  await b.getByRole('button', { name: 'Annehmen' }).click()
  await expect(b.getByRole('button', { name: /Testi/ })).toBeVisible()
  await b.goto(`/#/einladung/${fresh}`)
  await expect(b.getByText('Ihr seid schon befreundet.')).toBeVisible()
  await b.goto('/#/freunde')

  // A sees B and opens the friend sheet
  await expect(async () => {
    await a.reload()
    await expect(a.getByRole('button', { name: /Bea/ })).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 20_000 })
  await a.getByRole('button', { name: /Bea/ }).click()
  await expect(a.getByRole('dialog', { name: 'Bea' }).getByText(/Freunde seit/)).toBeVisible()
  await auditSheet(a, 'freund', { ...ux(info.project.name) })

  // challenges: a streak challenge, friends added afterwards, the link shared
  await a.getByRole('radio', { name: 'Challenges' }).click()
  await a.getByRole('button', { name: 'Challenge starten' }).click()
  const sheet = a.getByRole('dialog')
  await sheet.getByRole('radio', { name: 'Streak-Challenge' }).click()
  await sheet.getByRole('radio', { name: '14 Tage' }).click()
  await sheet.getByLabel('Name (optional)').fill('Streak-Test')
  await auditSheet(a, 'challenge-erstellen', { ...ux(info.project.name), keepOpen: true })
  await sheet.getByRole('button', { name: 'Starten' }).click()
  await toast(a, 'Challenge gestartet')
  const open = a.getByRole('dialog', { name: 'Streak-Test' })
  const members = open.locator('.list-row')
  await expect(members.filter({ hasText: 'Testi' })).toBeVisible()
  await expect(members.filter({ hasText: 'Bea' })).toHaveCount(0)
  await open.getByRole('button', { name: 'Link zur Challenge teilen' }).click()
  await expect.poll(() => lastLink(a)).toMatch(/#\/challenge\/[A-Za-z0-9-]+$/)
  const streakLink = await lastLink(a)
  await open.getByRole('button', { name: 'Bea' }).click()
  await open.getByRole('button', { name: 'Hinzufügen' }).click()
  await expect(members.filter({ hasText: 'Bea' })).toBeVisible()
  await auditSheet(a, 'challenge', { ...ux(info.project.name), keepOpen: true })
  await open.getByRole('button', { name: 'Challenge verlassen' }).click().catch(() => undefined)

  // a goal challenge that B joins through its link, then leaves
  const left = a.getByRole('dialog', { name: 'Streak-Test' })
  if (await left.isVisible()) await a.keyboard.press('Escape')
  await a.getByRole('button', { name: 'Challenge starten' }).click()
  await a.getByRole('dialog').getByLabel('Name (optional)').fill('Link-Test')
  await a.getByRole('dialog').getByRole('button', { name: 'Starten' }).click()
  const linkSheet = a.getByRole('dialog', { name: 'Link-Test' })
  await linkSheet.getByRole('button', { name: 'Link zur Challenge teilen' }).click()
  await expect.poll(() => lastLink(a)).not.toBe(streakLink)
  const joinUrl = await lastLink(a)
  await b.goto(joinUrl.slice(joinUrl.indexOf('/#/')))
  await expect(b.getByRole('heading', { name: 'Challenge', exact: true })).toBeVisible()
  await expect(b.getByText('Link-Test')).toBeVisible()
  await audit(b, 'challenge-beitritt', ux(info.project.name))
  await b.getByRole('button', { name: 'Mitmachen' }).click()
  await toast(b, 'Du machst mit')
  await expect(b.getByRole('button', { name: /Link-Test/ })).toBeVisible()
  await b.getByRole('button', { name: /Link-Test/ }).click()
  await accepting(b, () => b.getByRole('dialog').getByRole('button', { name: 'Challenge verlassen' }).click())
  await toast(b, 'Challenge verlassen')

  // A removes B as a friend
  await a.keyboard.press('Escape')
  await a.getByRole('radio', { name: 'Freunde', exact: true }).click()
  await a.getByRole('button', { name: /Bea/ }).click()
  await accepting(a, () => a.getByRole('dialog').getByRole('button', { name: 'Freund entfernen' }).click())
  await toast(a, 'Freund entfernt')
  await expect(a.getByText(/^Noch keine Freunde/)).toBeVisible()

  // an invitation opened before signing in is replayed after signing in
  const { page: c, context: cContext } = await anotherPhone(browser)
  const { email, password } = (await onboard(c))!
  await c.goto('/#/konto')
  await c.getByRole('button', { name: 'Abmelden' }).click()
  await c.getByRole('button', { name: 'Abmelden, Daten auf dem Gerät behalten' }).click()
  await expect(c.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible()
  await c.goto(`/#/einladung/${fresh}`)
  await expect(c.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible()
  await login(c, email, password)
  await expect(c.getByText('Testi lädt dich ein.')).toBeVisible()
  await expect(c.getByRole('button', { name: 'Annehmen' })).toBeVisible()

  await bContext.close()
  await cContext.close()
})

// ---------------------------------------------------------------------------------------------
// legal pages
// ---------------------------------------------------------------------------------------------

test('legal: imprint and privacy policy open without signing in', async ({ page }, info) => {
  const errors = watchConsole(page)
  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible()
  await audit(page, 'login', { ...ux(info.project.name), console: errors })
  await page.getByRole('radio', { name: 'Registrieren' }).click()
  await audit(page, 'registrieren', { ...ux(info.project.name), console: errors })

  await page.getByRole('link', { name: 'Impressum' }).click()
  await expect(page.getByRole('heading', { name: 'Impressum', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Angaben gemäß § 5 DDG' })).toBeVisible()
  await audit(page, 'impressum', { ...ux(info.project.name), console: errors })
  await page.getByRole('button', { name: 'Zurück' }).click()
  // back on the register form: the chosen tab is still there
  await expect(page.getByRole('heading', { name: 'Konto erstellen' })).toBeVisible()

  // the consent text links to the privacy policy
  await page.getByLabel('E-Mail').fill('wer@example.test')
  await page.getByRole('link', { name: 'Datenschutzerklärung' }).click()
  await expect(page.getByRole('heading', { name: 'Datenschutzerklärung', level: 1 })).toBeVisible()
  await expect(page.getByRole('heading', { name: '2. Kopie auf deinem Gerät' })).toBeVisible()
  await audit(page, 'datenschutz', { ...ux(info.project.name), console: errors })
  await page.getByRole('button', { name: 'Zurück' }).click()
  // what was typed is kept (the password is not)
  await expect(page.getByRole('heading', { name: 'Konto erstellen' })).toBeVisible()
  await expect(page.getByLabel('E-Mail')).toHaveValue('wer@example.test')
  await page.goto('/#/datenschutz')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await page.goto('/#/impressum')
  await expect(page.getByRole('heading', { name: 'Impressum', level: 1 })).toBeVisible()
})

// ---------------------------------------------------------------------------------------------
// animations
// ---------------------------------------------------------------------------------------------

/** Plan -> info sheet of the first exercise (or the named one). */
async function openExerciseInfo(page: Page, name?: string) {
  await page.getByRole('link', { name: 'Plan' }).click()
  await openAllPlanDays(page)
  await page.getByRole('button', { name: name ? `Infos zu ${name}` : /^Infos zu/ }).first().click()
  await expect(page.getByRole('dialog')).toBeVisible()
}

test.describe('animations with motion', () => {
  // the suite runs with reduced motion on; these tests are about the case where motion is wanted.
  // No service worker, so that page.route can answer the animation files itself.
  test.use({ reducedMotion: 'no-preference', serviceWorkers: 'block' })

  test('without its clip, the 2D animation plays, pauses and plays again', async ({ page }) => {
    // every pattern has a 3D clip; the Lottie file is what plays when the clip cannot load
    await page.route('**/anim3d/**', (route) => route.fulfill({ status: 404, body: 'not found' }))
    await onboard(page)
    await openExerciseInfo(page)
    const anim = page.getByRole('dialog').getByRole('img', { name: /^Animation:/ })
    await expect(anim).toHaveAttribute('data-state', 'playing')
    const svg = anim.locator('svg')
    await expect(svg).toBeVisible()
    const frame = () => svg.evaluate((el) => el.innerHTML)

    // while it plays the drawing changes ...
    const first = await frame()
    await expect.poll(frame).not.toBe(first)
    // ... after pause it stands still
    await page.getByRole('button', { name: 'Animation anhalten' }).click()
    await expect(anim).toHaveAttribute('data-state', 'paused')
    const still = await frame()
    await page.waitForTimeout(400)
    expect(await frame()).toBe(still)
    await page.getByRole('button', { name: 'Animation abspielen' }).click()
    await expect(anim).toHaveAttribute('data-state', 'playing')
    await expect.poll(frame).not.toBe(still)
  })

  test('neither clip nor 2D file: the player says so instead of showing an empty box', async ({ page }) => {
    await page.route('**/anim3d/**', (route) => route.fulfill({ status: 404, body: 'not found' }))
    await page.route('**/anim/**', (route) => route.fulfill({ status: 404, body: 'not found' }))
    await onboard(page)
    await openExerciseInfo(page)
    const anim = page.getByRole('dialog').getByRole('img', { name: 'Animation gerade nicht verfügbar' })
    await expect(anim).toHaveAttribute('data-state', 'failed')
    await expect(anim).toContainText('Animation gerade nicht verfügbar')
    await expect(page.getByRole('button', { name: /^Animation (anhalten|abspielen)$/ })).toHaveCount(0)
    // the rest of the sheet still works
    await expect(page.getByRole('dialog').getByRole('heading', { name: 'Ausführung' })).toBeVisible()
  })

  test('a clip-only pattern keeps its poster when the clip cannot play, and says so when the poster is missing too', async ({ page }) => {
    // cardio has no 2D animation: the still poster stands in, no Lottie file is asked for
    await page.context().route(/\/anim3d\/.*\.mp4/, (route) => route.fulfill({ status: 404, body: 'not found' }))
    await onboard(page)
    // a fresh page of the same account, with its listener attached before it navigates: nothing from "Heute"
    // (its crystal ball may fall back to a 2D animation) can leak into what is counted here
    const cardio = await page.context().newPage()
    const lottie: string[] = []
    cardio.on('request', (r) => r.url().includes('/anim/') && lottie.push(r.url()))
    await cardio.goto('/#/cardio')
    const poster = cardio.getByRole('img', { name: /^Animation:/ })
    await expect(poster).toHaveAttribute('data-state', 'poster')
    await expect.poll(() => poster.evaluate((img) => (img as HTMLImageElement).naturalWidth)).toBeGreaterThan(0)
    expect(lottie).toEqual([])
    await cardio.route(/\/anim3d\/.*\.jpg/, (route) => route.fulfill({ status: 404, body: 'not found' }))
    await cardio.reload()
    await expect(cardio.getByRole('img', { name: 'Animation gerade nicht verfügbar' })).toHaveAttribute('data-state', 'failed')
    expect(lottie).toEqual([])
  })

  test('a clip whose autoplay the browser declines shows Play, and a tap starts it', async ({ page }) => {
    test.skip(!(await playsClips(page)), 'this browser cannot play the clip and shows the 2D animation')
    await page.context().addInitScript(() => {
      const w = window as unknown as { __decline: boolean }
      w.__decline = true
      const play = HTMLMediaElement.prototype.play
      HTMLMediaElement.prototype.play = function () {
        return w.__decline ? Promise.reject(new DOMException('autoplay declined', 'NotAllowedError')) : play.call(this)
      }
    })
    await onboard(page)
    // the player of the cardio page on a page of its own, not the decorative clip in the crystal ball on "Heute"
    const cardio = await page.context().newPage()
    await cardio.goto('/#/cardio')
    const video = cardio.locator('video')
    await expect(video).toHaveAttribute('data-state', 'paused')
    await cardio.evaluate(() => ((window as unknown as { __decline: boolean }).__decline = false))
    await cardio.getByRole('button', { name: 'Animation abspielen' }).click()
    await expect(video).toHaveAttribute('data-state', 'playing')
    await expect.poll(() => video.evaluate((v) => !(v as HTMLVideoElement).paused)).toBe(true)
  })

  test('the squat plays as a 3D clip when one exists, else as the 2D animation', async ({ page }) => {
    await onboard(page)
    // the back squat is not in a beginner plan, so add it
    await page.getByRole('link', { name: 'Plan' }).click()
    await openAllPlanDays(page)
    await page.getByRole('button', { name: 'Übung hinzufügen' }).first().click()
    await page.getByLabel('Übung suchen').fill('Kniebeuge (Langhantel)')
    await page.getByRole('dialog').locator('.list-row', { hasText: 'Kniebeuge (Langhantel)' }).first().click()
    await page.getByRole('button', { name: 'Infos zu Kniebeuge (Langhantel)' }).click()
    const dialog = page.getByRole('dialog')

    // clips play by default for every pattern in the generated list (empty until the batch render)
    if (!('squat' in CLIP_VERSION)) {
      await expect(dialog.getByRole('img', { name: /^Animation:/ }).locator('svg')).toBeVisible()
      await expect(dialog.locator('video')).toHaveCount(0)
    } else if (await playsClips(page)) {
      // a browser with H.264 or HEVC (Safari, Chromium on macOS): the clip is a video that plays and pauses
      const video = dialog.locator('video')
      await expect(video).toBeVisible()
      await expect(video).toHaveAttribute('data-state', 'playing')
      await expect(video).toHaveAttribute('aria-label', /^Animation:/)
      await page.getByRole('button', { name: 'Animation anhalten' }).click()
      await expect(video).toHaveAttribute('data-state', 'paused')
      await page.getByRole('button', { name: 'Animation abspielen' }).click()
      await expect(video).toHaveAttribute('data-state', 'playing')
    } else {
      // no H.264 or HEVC here (Chromium on Linux): the <video> is tried first, then the 2D animation takes over
      test.info().annotations.push({ type: 'note', description: 'no H.264/HEVC in this browser: asserted the fallback to the 2D animation' })
      await expect(dialog.locator('video')).toHaveCount(0)
      await expect(dialog.getByRole('img', { name: /^Animation:/ }).locator('svg')).toBeVisible()
    }
  })
})

test('animations: with reduced motion they start paused and can be started', async ({ page }) => {
  await onboard(page)
  await openExerciseInfo(page)
  const anim = page.getByRole('dialog').getByRole('img', { name: /^Animation:/ })
  await expectAnimation(page.getByRole('dialog'))
  await expect(anim).toHaveAttribute('data-state', 'paused')
  await page.getByRole('button', { name: 'Animation abspielen' }).click()
  await expect(anim).toHaveAttribute('data-state', 'playing')
})

// ---------------------------------------------------------------------------------------------
// offline
// ---------------------------------------------------------------------------------------------

/** The service worker controls the page and has cached the entry bundle and the lazy page chunks. */
async function warmCache(page: Page) {
  await page.waitForFunction(async (wanted) => {
    if (!navigator.serviceWorker.controller) return false
    const keys = (await Promise.all((await caches.keys()).map(async (n) => (await caches.open(n)).keys()))).flat()
    return wanted.every((n) => keys.some((r) => r.url.includes(`/assets/${n}-`)))
  }, ['index', 'vendor', 'Nutrition', 'Progress', 'More', 'Plan', 'Friends', 'Legal', 'Achievements', 'Onboarding', 'Workout'])
  // the last chunks are in the cache list; give their bodies a moment to land before the network goes
  await page.waitForTimeout(500)
}

test.describe('offline', () => {
  test('a first visit while offline opens from the warm cache', async ({ page, context }) => {
    await onboard(page)
    await warmCache(page)
    await context.setOffline(true)
    // a new tab that has never loaded the app: only the service worker can answer
    const fresh = await context.newPage()
    await fresh.goto('/')
    await expect(fresh.getByRole('heading', { name: /Testi/ })).toBeVisible()
    await fresh.getByRole('link', { name: 'Plan' }).click()
    await expect(fresh.getByRole('heading', { name: 'Ganzkörper A' })).toBeVisible()
    await fresh.getByRole('link', { name: 'Ernährung' }).click()
    await expect(fresh.getByRole('button', { name: 'Zu Frühstück hinzufügen' })).toBeVisible()
    // what needs the network says so: the friends page keeps the last state and tells why
    await fresh.goto('/#/freunde')
    await expect(fresh.getByText(/brauchen eine Internetverbindung/)).toBeVisible()
    await context.setOffline(false)
  })

  test('an animation that was seen once still plays offline', async ({ page, context }) => {
    await onboard(page)
    await warmCache(page)
    await openExerciseInfo(page)
    await expectAnimation(page.getByRole('dialog'))
    // the service worker stores the file after the page got it: the clip where it plays, else the 2D file
    const stored = (await playsClips(page)) ? ['/anim3d/', '.mp4?v='] : ['/anim/', '.json?v=']
    await page.waitForFunction(async ([dir, file]) => {
      const keys = (await Promise.all((await caches.keys()).map(async (n) => (await caches.open(n)).keys()))).flat()
      return keys.some((r) => r.url.includes(dir) && r.url.includes(file))
    }, stored)
    await page.getByRole('button', { name: 'Schließen' }).click()

    await context.setOffline(true)
    await page.reload()
    await expect(page.locator('h1')).toBeVisible()
    await openExerciseInfo(page)
    const anim = page.getByRole('dialog').getByRole('img', { name: /^Animation:/ })
    await expectAnimation(page.getByRole('dialog'))
    await expect(anim).not.toHaveAttribute('data-state', 'failed')
    await context.setOffline(false)
  })
})

// ---------------------------------------------------------------------------------------------
// regressions: bugs the audit found, now fixed
// ---------------------------------------------------------------------------------------------

test.describe('regressions found by the audit', () => {
  test('an open invite page does not trap the Back button', async ({ page }) => {
    await onboard(page)
    await page.goto('/#/freunde')
    const code = (await page.getByText(/^[A-Z2-9]{8}$/).textContent())!
    await page.goto(`/#/einladung/${code}`)
    await expect(page.getByText('Das ist deine eigene Einladung.')).toBeVisible()
    await page.waitForTimeout(3500) // any sync tick will do
    await page.getByRole('button', { name: 'Zurück' }).click()
    await expect(page).not.toHaveURL(/einladung/, { timeout: 2000 })
  })

  test('"delete all data" also removes the profile and the plan', async ({ page }) => {
    await onboard(page)
    await page.goto('/#/einstellungen')
    await accepting(page, () => page.getByRole('button', { name: 'Alle Daten löschen' }).click())
    await expect(page.getByLabel('Wie dürfen wir dich nennen? (optional)')).toBeVisible({ timeout: 2000 })
  })

  test('the app opens offline when it was visited once and never reloaded', async ({ page, context }) => {
    await onboard(page)
    await page.waitForFunction(async () => {
      if (!navigator.serviceWorker.controller) return false
      const keys = (await Promise.all((await caches.keys()).map(async (n) => (await caches.open(n)).keys()))).flat()
      return ['Nutrition', 'Progress', 'More', 'Plan'].every((n) => keys.some((r) => r.url.includes(`/assets/${n}-`)))
    })
    await context.setOffline(true)
    const fresh = await context.newPage()
    await fresh.goto('/')
    await expect(fresh.getByRole('heading', { name: /Testi/ })).toBeVisible({ timeout: 3000 })
    // the pages load too, not only the first screen
    await fresh.getByRole('link', { name: 'Plan' }).click()
    await expect(fresh.getByRole('heading', { name: 'Ganzkörper A' })).toBeVisible()
    await context.setOffline(false)
  })

  test('the register form survives a look at the privacy policy', async ({ page }) => {
    await page.goto('/')
    await page.getByRole('radio', { name: 'Registrieren' }).click()
    await page.getByLabel('E-Mail').fill('wer@example.test')
    await page.getByLabel('Passwort', { exact: true }).fill('geheim-geheim-geheim')
    await page.getByRole('checkbox').check()
    await page.getByRole('link', { name: 'Datenschutzerklärung' }).click()
    await page.getByRole('button', { name: 'Zurück' }).click()
    await expect(page.getByLabel('E-Mail')).toHaveValue('wer@example.test')
    await expect(page.getByRole('checkbox')).toBeChecked()
    // the password is never kept
    await expect(page.getByLabel('Passwort', { exact: true })).toHaveValue('')
    expect(await page.evaluate(() => JSON.stringify({ ...sessionStorage, ...localStorage }))).not.toContain('geheim-geheim-geheim')
  })

  test('a toast is announced while a sheet is open', async ({ page }) => {
    await onboard(page)
    await page.getByRole('link', { name: 'Plan' }).click()
    await openAllPlanDays(page)
    await page.locator('.list-row > button').first().click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await page.getByRole('button', { name: 'Übung künftig ausschließen' }).click()
    // the live region is outside what the sheet hides, and the visible toast is still shown
    await toast(page, 'Wird bei neuen Plänen nicht mehr verwendet')
    await expect(page.locator('div.fixed[aria-hidden="true"]').filter({ hasText: 'Wird bei neuen Plänen nicht mehr verwendet' })).toBeVisible()
  })

  test('a backup restores the data after a wipe', async ({ page }) => {
    await onboard(page)
    await page.goto('/#/einstellungen')
    const download = page.waitForEvent('download')
    await page.getByRole('button', { name: 'Sicherung herunterladen' }).click()
    const backup = readFileSync((await (await download).path())!, 'utf8')
    await accepting(page, () => page.getByRole('button', { name: 'Alle Daten löschen' }).click())
    await expect(page.getByLabel('Wie dürfen wir dich nennen? (optional)')).toBeVisible()
    await page.goto('/#/')
    // onboarding is showing: restoring needs the settings page, so the backup goes in through a new plan first
    await page.getByLabel('Wie dürfen wir dich nennen? (optional)').fill('Neu')
    await page.getByRole('button', { name: 'Plan erstellen' }).click()
    await page.getByRole('button', { name: /Muskelaufbau/ }).click()
    for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Weiter' }).click()
    await page.getByRole('button', { name: "Los geht's" }).click()
    await page.goto('/#/einstellungen')
    await page.locator('input[type="file"]').setInputFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(backup) })
    await toast(page, 'Sicherung wiederhergestellt')
    await page.goto('/#/')
    await expect(page.getByRole('heading', { name: /Testi/ })).toBeVisible()
  })
})
