import { type Page } from '@playwright/test'
import { expect, onboard, openAllPlanDays, test, uniqueEmail, PASSWORD } from './helpers.ts'
import { LABELS, type AuditLang } from './labels.ts'
import { audit, AUDIT_LANGS, auditSheet, markComplete, watchConsole, type Console } from './ux.ts'

/**
 * UX audit: every route and every sheet/dialog the app has, in light and dark, in German, English
 * and Vietnamese, at 320 and 390 CSS px. Nothing is asserted about the findings (see ux.ts): they go
 * to docs/ux-audit/findings.json and the screenshots to docs/ux-audit/shots/. What is asserted is
 * that every screen could be reached, so the audit cannot quietly shrink.
 */

const LANGS: readonly AuditLang[] = AUDIT_LANGS
const WIDTHS = [320, 390]
const THEMES = ['light', 'dark'] as const
const HEIGHT = 800

test.describe.configure({ mode: 'parallel' })

type Opts = { source: string; project: string; console: Console }
type L = Record<string, string>

/** Show the app in this width and theme (the language is set once per test, with a reload). */
async function configure(page: Page, width: number, theme: 'light' | 'dark') {
  await page.setViewportSize({ width, height: HEIGHT })
  await page.evaluate((t) => {
    localStorage.setItem('zyklus-theme', t)
    document.documentElement.setAttribute('data-theme', t)
  }, theme)
}

async function go(page: Page, hash: string) {
  await page.goto(`/#${hash}`)
  // every screen has a heading (the legal pages have no <main>, so not that)
  await page.locator('h1').first().waitFor({ timeout: 10_000 })
}

/** Open the radio of a segmented control by its label. */
const radio = (page: Page, name: string) => page.getByRole('radio', { name, exact: true }).click()

interface Screen {
  where: string
  /** reach the screen; for a sheet, open it */
  open: (page: Page, l: L) => Promise<void>
  sheet?: boolean
}

const route = (where: string, hash: string): Screen => ({ where, open: (p) => go(p, hash) })

const SCREENS: Screen[] = [
  route('heute', '/'),
  route('plan', '/plan'),
  { where: 'plan-offen', open: async (p) => (await go(p, '/plan'), openAllPlanDays(p)) },
  route('ernaehrung', '/ernaehrung'),
  { where: 'ernaehrung-planer', open: async (p, l) => (await go(p, '/ernaehrung'), radio(p, l.tabPlanner)) },
  route('fortschritt', '/fortschritt'),
  { where: 'fortschritt-kraft', open: async (p, l) => (await go(p, '/fortschritt'), radio(p, l.tabStrength)) },
  { where: 'fortschritt-koerper', open: async (p, l) => (await go(p, '/fortschritt'), radio(p, l.tabBody)) },
  { where: 'fortschritt-verlauf', open: async (p, l) => (await go(p, '/fortschritt'), radio(p, l.tabHistory)) },
  route('zyklus', '/zyklus'),
  route('mehr', '/mehr'),
  route('mobility', '/mobility'),
  route('cardio', '/cardio'),
  route('einstellungen', '/einstellungen'),
  route('modus', '/modus'),
  route('wissen', '/wissen'),
  route('erfolge', '/erfolge'),
  route('freunde', '/freunde'),
  { where: 'freunde-challenges', open: async (p, l) => (await go(p, '/freunde'), radio(p, l.tabChallenges)) },
  route('konto', '/konto'),
  route('impressum', '/impressum'),
  route('datenschutz', '/datenschutz'),

  // sheets and dialogs
  { where: 'checkin', sheet: true, open: async (p, l) => (await go(p, '/'), p.getByRole('button', { name: l.start, exact: true }).click()) },
  { where: 'plan-slot', sheet: true, open: async (p) => (await go(p, '/plan'), await openAllPlanDays(p), p.locator('.list-row > button').first().click()) },
  { where: 'plan-info', sheet: true, open: async (p, l) => (await go(p, '/plan'), await openAllPlanDays(p), p.getByRole('button', { name: new RegExp(`^${l.infoPrefix}`) }).first().click()) },
  { where: 'plan-add', sheet: true, open: async (p, l) => (await go(p, '/plan'), await openAllPlanDays(p), p.getByRole('button', { name: l.addExercise }).first().click()) },
  {
    where: 'plan-custom',
    sheet: true,
    open: async (p, l) => {
      await go(p, '/plan')
      await p.getByRole('button', { name: l.addExercise }).first().click()
      await p.getByRole('button', { name: l.createCustom }).click()
    },
  },
  { where: 'plan-program', sheet: true, open: async (p, l) => (await go(p, '/plan'), p.getByRole('button', { name: l.changeProgram }).click()) },
  { where: 'essen-eintragen', sheet: true, open: async (p, l) => (await go(p, '/ernaehrung'), p.getByRole('button', { name: l.addTo.replace('@@', l.mealBreakfast) }).click()) },
  { where: 'essen-eintrag', sheet: true, open: async (p) => (await go(p, '/ernaehrung'), p.locator('[data-slot="card"] button.list-row').first().click()) },
  { where: 'supplements', sheet: true, open: async (p, l) => (await go(p, '/ernaehrung'), p.getByRole('button', { name: l.supplementsAdd, exact: true }).click()) },
  { where: 'muskel', sheet: true, open: async (p) => (await go(p, '/fortschritt'), p.locator('button.list-row[aria-label]').first().click()) },
  {
    where: 'gewicht',
    sheet: true,
    open: async (p, l) => (await go(p, '/fortschritt'), await radio(p, l.tabBody), p.getByRole('button', { name: l.log, exact: true }).click()),
  },
  {
    where: 'koerpermasse',
    sheet: true,
    open: async (p, l) => (await go(p, '/fortschritt'), await radio(p, l.tabBody), p.getByRole('button', { name: l.measure }).click()),
  },
  {
    where: 'training-detail',
    sheet: true,
    open: async (p, l) => (await go(p, '/fortschritt'), await radio(p, l.tabHistory), p.locator('button.list-row').first().click()),
  },
  { where: 'mobility-player', sheet: true, open: async (p) => (await go(p, '/mobility'), p.locator('button.glass-card').first().click()) },
  { where: 'passwort-aendern', sheet: true, open: async (p, l) => (await go(p, '/konto'), p.getByRole('button', { name: l.changePassword }).click()) },
  { where: 'abmelden', sheet: true, open: async (p, l) => (await go(p, '/konto'), p.getByRole('button', { name: l.logout, exact: true }).click()) },
  { where: 'konto-loeschen', sheet: true, open: async (p, l) => (await go(p, '/konto'), p.getByRole('button', { name: l.deleteAccount }).click()) },
  { where: 'challenge-erstellen', sheet: true, open: async (p, l) => (await go(p, '/freunde'), await radio(p, l.tabChallenges), p.getByRole('button', { name: l.challengeCreate }).click()) },
]

/** Screens that need a running workout. */
const TRAINING: Screen[] = [
  { where: 'training', open: async (p) => p.locator('.sticky-bar').waitFor() },
  { where: 'uebung-tauschen', sheet: true, open: async (p) => p.locator('[data-slot="card"]').first().locator('button').nth(1).click() },
  { where: 'uebung-info', sheet: true, open: async (p) => p.locator('[data-slot="card"]').first().locator('button').first().click() },
  { where: 'training-beenden', sheet: true, open: async (p) => p.locator('.sticky-bar').getByRole('button').last().click() },
]

async function visit(page: Page, screens: Screen[], l: L, opts: Opts) {
  for (const s of screens) {
    await s.open(page, l)
    if (s.sheet) await auditSheet(page, s.where, opts)
    else await audit(page, s.where, opts)
  }
}

for (const lang of LANGS) {
  test(`ux audit: all screens, ${lang}`, async ({ page }, info) => {
    test.setTimeout(15 * 60_000)
    const l = LABELS[lang]
    await page.setViewportSize({ width: 390, height: HEIGHT })

    // data to look at, made in German: a food entry and one finished workout
    await onboard(page)
    await page.getByRole('link', { name: 'Ernährung' }).click()
    await page.getByRole('button', { name: 'Zu Frühstück hinzufügen' }).click()
    await page.getByRole('radio', { name: 'Text', exact: true }).click()
    await page.getByLabel('Mahlzeit als Text').fill('250g Skyr')
    await page.getByRole('button', { name: '1 Lebensmittel eintragen' }).click()
    await expect(page.getByRole('button', { name: /^Skyr natur/ })).toBeVisible()
    await page.goto('/#/')
    await page.getByRole('button', { name: 'Training starten', exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Training starten' }).click()
    const first = page.locator('[data-slot="card"]').first()
    await first.getByLabel('Gewicht Satz T').fill('60')
    await first.getByLabel('Wiederholungen Satz T').fill('10')
    await first.getByRole('button', { name: 'Satz T abhaken' }).click()
    await page.getByRole('button', { name: 'Fertig' }).click()
    await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
    await page.getByRole('dialog').filter({ hasText: 'Deine Flamme brennt' }).getByRole('button', { name: 'Weiter' }).click()

    // the app in this language from now on
    await page.evaluate((x) => localStorage.setItem('zyklus-lang', x), lang)
    await page.goto('/')
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    await expect(page.getByRole('link', { name: l.navToday })).toBeVisible()

    const opts: Opts = { source: 'matrix', project: info.project.name, console: watchConsole(page) }
    for (const width of WIDTHS) {
      for (const theme of THEMES) {
        await configure(page, width, theme)
        await visit(page, SCREENS, l, opts)
      }
    }

    // the workout screens: start one (left running) and look at it
    await page.setViewportSize({ width: 390, height: HEIGHT })
    await go(page, '/')
    await page.getByRole('button', { name: l.start, exact: true }).click()
    await page.getByRole('dialog').getByRole('button', { name: l.start }).click()
    await expect(page).toHaveURL(/#\/training/)
    // a finished set starts the rest timer: the bar sits over the bottom of the page
    const inputs = page.locator('.set-row input.set-input')
    await inputs.nth(0).fill('60')
    await inputs.nth(1).fill('10')
    await page.locator('.set-row button.check').first().click()
    await expect(page.getByTestId('workout.timer')).toBeVisible()
    for (const width of WIDTHS) {
      for (const theme of THEMES) {
        await configure(page, width, theme)
        await visit(page, TRAINING, l, opts)
      }
    }
    markComplete(`all-screens-${lang}`)
  })

  test(`ux audit: signed out, ${lang}`, async ({ page }, info) => {
    test.setTimeout(10 * 60_000)
    const l = LABELS[lang]
    await page.goto('/')
    await page.evaluate((x) => localStorage.setItem('zyklus-lang', x), lang)
    await page.reload()
    await expect(page.locator('html')).toHaveAttribute('lang', lang)
    const opts: Opts = { source: 'matrix', project: info.project.name, console: watchConsole(page) }

    for (const width of WIDTHS) {
      for (const theme of THEMES) {
        await configure(page, width, theme)
        await page.goto('/#/')
        await page.getByRole('radio', { name: l.login, exact: true }).click()
        await audit(page, 'anmelden', opts)
        await page.getByRole('button', { name: l.forgot }).click()
        await auditSheet(page, 'passwort-vergessen', opts)
        await page.getByRole('radio', { name: l.register, exact: true }).click()
        await audit(page, 'registrieren', opts)

        // the "check your mailbox" screen: register for real, then go back
        await page.getByLabel(/^(E-Mail|Email)$/).fill(uniqueEmail('audit'))
        await page.locator('input[type="password"]').fill(PASSWORD)
        await page.getByRole('checkbox').check()
        await page.locator('form button[type="submit"]').click()
        // the form has a heading and buttons too: only this control proves the mailbox screen is up
        const back = page.getByTestId('auth.check.back')
        await back.waitFor()
        await audit(page, 'konto-pruefen', opts)
        await back.click()
      }
    }
    markComplete(`signed-out-${lang}`)
  })
}
