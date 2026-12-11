import { expect, test as base, type BrowserContext, type Locator, type Page } from '@playwright/test'
import { confirm } from './mailbox.ts'

/**
 * Shared steps of the end-to-end specs: a fresh account, onboarding, and the Open Food Facts
 * fixtures. smoke.spec.ts and journey.spec.ts both build on them.
 */

let counter = 0
export const PASSWORD = 'ein-langes-test-passwort'
export const uniqueEmail = (prefix = 'e2e') => `${prefix}-${Date.now()}-${counter++}-${Math.random().toString(36).slice(2, 8)}@example.test`

/** Create a fresh account; the app then shows onboarding. */
export async function signUp(page: Page, email = uniqueEmail(), password = PASSWORD) {
  await page.goto('/')
  await page.getByRole('radio', { name: 'Registrieren' }).click()
  await page.getByLabel('E-Mail').fill(email)
  await page.getByLabel('Passwort').fill(password)
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: 'Konto erstellen' }).click()
  // registration only sends a mail; the link in it confirms the address and signs in
  await expect(page.getByRole('heading', { name: 'Schau in dein Postfach' })).toBeVisible()
  await confirm(page, email, 'Zur App')
  return { email, password }
}

/** Sign up (unless `register` is false), answer onboarding with the defaults and land on "Heute". */
export async function onboard(page: Page, register = true, name = 'Testi') {
  const account = register ? await signUp(page) : undefined
  await page.getByLabel('Wie dürfen wir dich nennen? (optional)').fill(name)
  await page.getByRole('button', { name: 'Plan erstellen' }).click()
  await page.getByRole('button', { name: /Muskelaufbau/ }).click()
  // goal, level, place, days, duration, body, activity
  for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByRole('heading', { name: name ? `Dein Plan, ${name}` : 'Dein Plan' })).toBeVisible()
  await page.getByRole('button', { name: "Los geht's" }).click()
  await expect(page.getByRole('heading', { name: name ? new RegExp(name) : /./ }).first()).toBeVisible()
  return account
}

/**
 * Whether this browser can play the 3D clips (H.264 or HEVC in MP4). Safari can, and so can Playwright's Chromium on
 * macOS (system decoder); a Chromium build without the proprietary codecs (Linux) cannot, and there every player falls
 * back to the 2D animation. Asked of the browser rather than assumed from its name: that assumption hid the bug that
 * Chrome showed the 2D animation although it plays H.264 (e2e/real-chrome.spec.ts).
 */
export async function playsClips(page: Page): Promise<boolean> {
  return page.evaluate(() => {
    const v = document.createElement('video')
    return v.canPlayType('video/mp4; codecs="avc1.42E01E"') !== '' || v.canPlayType('video/mp4; codecs="hvc1"') !== ''
  })
}

/**
 * The exercise animation in `scope` is on screen. Every pattern has a 3D clip: a browser that plays it shows it as a
 * <video> (and has loaded it); one that cannot (playsClips) falls back to the 2D Lottie animation, drawn as SVG.
 */
export async function expectAnimation(scope: Page | Locator) {
  const anim = scope.getByRole('img', { name: /^Animation:/ })
  const page = 'page' in scope ? (scope as Locator).page() : (scope as Page)
  if (await playsClips(page)) {
    await expect(anim).toHaveJSProperty('tagName', 'VIDEO')
    await expect.poll(() => anim.evaluate((v) => (v as HTMLVideoElement).readyState)).toBeGreaterThan(0)
  } else {
    await expect(anim.locator('svg')).toBeVisible()
  }
}

let ipCounter = 0
/**
 * The API rate-limits by client address and every test runs from this one machine (20 sign-ins and
 * 60 token checks per hour would stop a suite of this size). Each context gets an address of its own
 * in the forwarded-for header the API reads, as if it were a different phone on a different network.
 */
export async function ownAddress(context: BrowserContext) {
  const ip = `10.${(process.pid % 250) + 1}.${Math.floor(ipCounter / 250) % 250}.${(ipCounter++ % 250) + 1}`
  // extra headers rather than a route: WebKit ignores a header override in route.continue()
  await context.setExtraHTTPHeaders({ 'x-forwarded-for': ip })
  await lighterPaintingOnLinuxWebKit(context)
}

/**
 * CI runners have no GPU, so WebKitGTK paints `backdrop-filter` in software. Screens with many glass buttons then take
 * 10 to 45 s per frame and no click ever sees a stable element (CI run 46689666871, docs/review-2026-12-web.md).
 * The full-screen colour fields behind everything (`body::before`, 36 s drift) and the scroll-driven glass sheen on
 * `:root` repaint the whole page every frame, which costs the same there (CI run 46750987345: sheets and dialogs).
 * Only there the blur and these two decorative animations are switched off; layout, viewport units, video, the
 * exercise animations and the PWA are still tested in WebKit, and no test asserts on them. WebKit on macOS and real
 * Safari keep everything.
 */
async function lighterPaintingOnLinuxWebKit(context: BrowserContext) {
  if (process.platform !== 'linux' || context.browser()?.browserType().name() !== 'webkit') return
  await context.addInitScript(() => {
    const add = () => {
      const style = document.createElement('style')
      style.textContent =
        '*,*::before,*::after{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}' +
        ':root,body::before{animation:none!important}'
      document.documentElement.appendChild(style)
    }
    if (document.documentElement) add()
    else document.addEventListener('DOMContentLoaded', add, { once: true })
  })
}

/** `test` whose contexts each count as a separate client for the API's rate limits. */
export const test = base.extend({
  context: async ({ context }, provide) => {
    await ownAddress(context)
    await provide(context)
  },
})
export { expect }

// ---- Open Food Facts: network, so the specs answer it themselves ----

export const OFF_PRODUCT = {
  code: '4000000000017',
  product_name: 'Testmüsli',
  product_name_de: 'Testmüsli',
  brands: 'Testmarke, Zweitmarke',
  serving_quantity: 40,
  nutriments: {
    'energy-kcal_100g': 380,
    proteins_100g: 10,
    carbohydrates_100g: 60,
    fat_100g: 8,
    iron_100g: 0.004,
    iron_unit: 'g',
    potassium_100g: 0.4,
    potassium_unit: 'g',
  },
}

/** Answer the search proxy (/off/...) and the barcode API (world.openfoodfacts.org) with the fixture above. */
export async function mockOff(page: Page) {
  await page.route('**/off/**', (route) => route.fulfill({ json: { hits: [OFF_PRODUCT] } }))
  await page.route('https://world.openfoodfacts.org/**', (route) => {
    const code = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop()!.replace('.json', ''))
    if (code === OFF_PRODUCT.code) return route.fulfill({ json: { status: 1, product: OFF_PRODUCT } })
    return route.fulfill({ status: 404, json: { status: 0 } })
  })
}

/** On the plan page: open every day card (they are closed until opened; the state is remembered on the device). */
export async function openAllPlanDays(page: Page) {
  const toggles = page.getByTestId('plan.day.toggle')
  await expect(toggles.first()).toBeVisible()
  for (let i = 0, n = await toggles.count(); i < n; i++) {
    if ((await toggles.nth(i).getAttribute('aria-expanded')) === 'false') await toggles.nth(i).click()
  }
}
