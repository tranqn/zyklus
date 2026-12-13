import { type Locator } from '@playwright/test'
import { expect, expectAnimation, onboard, playsClips, openAllPlanDays, ownAddress, signUp, test } from './helpers.ts'
import { confirmationLink } from './mailbox.ts'

test('onboarding: the age can be typed, not only stepped', async ({ page }) => {
  await signUp(page)
  await page.getByLabel('Wie dürfen wir dich nennen? (optional)').fill('Testi')
  await page.getByRole('button', { name: 'Plan erstellen' }).click()
  await page.getByRole('button', { name: /Muskelaufbau/ }).click()
  const age = page.getByLabel('Alter', { exact: true })
  for (let i = 0; i < 7 && !(await age.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(age).toBeVisible()

  // a partial number must survive: clamped per keystroke, "1" would jump to the minimum of 14
  await age.fill('1')
  await expect(age).toHaveValue('1')
  await age.fill('18')
  await age.press('Enter')
  await expect(age).toHaveValue('18')

  // below the minimum it clamps, but only once the field is left
  await age.fill('5')
  await expect(age).toHaveValue('5')
  await age.press('Enter')
  await expect(age).toHaveValue('14')

  // the buttons still work and still carry their accessible names
  await page.getByRole('button', { name: 'Alter erhöhen' }).click()
  await expect(age).toHaveValue('15')
})

/*
 * Every Stepper value is an input whose width follows the longest number it may show. A field a
 * few pixels too narrow cuts the last digit off ("21" for 210) without any error, so this fills
 * each one with its longest value, typed and committed, at desktop, phone and smallest-phone width.
 */
const WIDTHS = [
  { width: 1280, height: 800 },
  { width: 390, height: 800 },
  { width: 360, height: 800 },
  { width: 320, height: 800 },
]

/** The text of the input is fully visible: not wider than its box, not under a stepper button, buttons stay tappable. */
async function expectFullyVisible(input: Locator, where: string) {
  const m = await input.evaluate((el) => {
    const i = el as HTMLInputElement
    const row = i.closest('.flex.items-center')!
    const [dec, inc] = Array.from(row.querySelectorAll('button')).map((b) => b.getBoundingClientRect())
    const r = i.getBoundingClientRect()
    return { text: i.value, scroll: i.scrollWidth, client: i.clientWidth, left: r.left, right: r.right, decRight: dec.right, incLeft: inc.left, btnW: Math.min(dec.width, inc.width), btnH: Math.min(dec.height, inc.height), page: document.documentElement.scrollWidth - window.innerWidth }
  })
  const msg = `${where}: "${m.text}"`
  expect(m.scroll, `${msg} is cut off (scrollWidth ${m.scroll} > clientWidth ${m.client})`).toBeLessThanOrEqual(m.client)
  expect(m.left, `${msg} runs under the minus button`).toBeGreaterThanOrEqual(m.decRight - 0.5)
  expect(m.right, `${msg} runs under the plus button`).toBeLessThanOrEqual(m.incLeft + 0.5)
  expect(Math.min(m.btnW, m.btnH), `${msg}: stepper buttons below 44 px`).toBeGreaterThanOrEqual(44)
  expect(m.page, `${msg}: the page scrolls sideways`).toBeLessThanOrEqual(0)
}

/** Longest typed text first (still in the draft), then committed with Enter, which clamps and formats it. */
async function expectMaxValuesFit(inputs: { input: Locator; typed: string; where: string }[]) {
  for (const { input, typed, where } of inputs) {
    await input.fill(typed)
    await expectFullyVisible(input, `${where} typed`)
    await input.press('Enter')
    await expectFullyVisible(input, `${where} committed`)
  }
}

test('steppers: the longest numbers are never cut off on desktop, phone and small phone', async ({ page }) => {
  test.setTimeout(Math.max(120_000, test.info().project.timeout))
  await signUp(page)
  await page.getByLabel('Wie dürfen wir dich nennen? (optional)').fill('Testi')
  await page.getByRole('button', { name: 'Plan erstellen' }).click()
  await page.getByRole('button', { name: /Muskelaufbau/ }).click()
  const age = page.getByLabel('Alter', { exact: true })
  for (let i = 0; i < 7 && !(await age.isVisible()); i++) await page.getByRole('button', { name: 'Weiter' }).click()
  await expect(age).toBeVisible()

  // onboarding, body data: age, height, weight (decimal comma, half steps)
  const body = [
    { input: age, typed: '99', where: 'onboarding age' },
    { input: page.getByTestId('onboarding.height'), typed: '210', where: 'onboarding height' },
    { input: page.getByTestId('onboarding.weight'), typed: '250,5', where: 'onboarding weight' },
    { input: page.getByTestId('onboarding.weight'), typed: '150,55', where: 'onboarding weight (two decimals)' },
  ]
  for (const size of WIDTHS) {
    await page.setViewportSize(size)
    await expectMaxValuesFit(body.map((b) => ({ ...b, where: `${b.where} @${size.width}` })))
  }

  await page.getByRole('button', { name: 'Weiter' }).click()
  await page.getByRole('button', { name: 'Weiter' }).click()
  await page.getByRole('button', { name: "Los geht's" }).click()
  await expect(page.getByRole('heading', { name: /Testi/ }).first()).toBeVisible()

  for (const size of WIDTHS) {
    await page.setViewportSize(size)
    const at = `@${size.width}`

    // settings: age and height
    await page.goto('/#/einstellungen')
    await expectMaxValuesFit([
      { input: page.getByTestId('settings.age'), typed: '99', where: `settings age ${at}` },
      { input: page.getByTestId('settings.height'), typed: '210', where: `settings height ${at}` },
    ])

    // the weight sheet on "Heute": one decimal, up to 300 kg
    await page.goto('/#/')
    await page.getByRole('button', { name: /^(Gewicht|[\d,]+ kg)$/ }).click()
    const sheet = page.getByRole('dialog')
    await expectMaxValuesFit([
      { input: sheet.getByLabel('Gewicht', { exact: true }), typed: '300,5', where: `weight sheet ${at}` },
      { input: sheet.getByLabel('Gewicht', { exact: true }), typed: '150,55', where: `weight sheet two decimals ${at}` },
    ])
    await page.keyboard.press('Escape')
    await expect(sheet).toBeHidden()

    // the slot editor of the plan: sets, repetitions (two to a row) and rest
    await page.goto('/#/plan')
    const toggle = page.getByTestId('plan.day.toggle').first()
    await expect(toggle).toBeVisible()
    // the open state of a day survives navigation: open it only when it is closed
    if ((await toggle.getAttribute('aria-expanded')) === 'false') await toggle.click()
    await page.locator('.list-row button').first().click()
    const editor = page.getByRole('dialog')
    await expectMaxValuesFit([
      { input: editor.getByLabel('Sätze', { exact: true }), typed: '8', where: `plan sets ${at}` },
      { input: editor.getByLabel('Minimale Wiederholungen', { exact: true }), typed: '30', where: `plan reps min ${at}` },
      { input: editor.getByLabel('Maximale Wiederholungen', { exact: true }), typed: '40', where: `plan reps max ${at}` },
      { input: editor.getByLabel('Satzpause', { exact: true }), typed: '420', where: `plan rest ${at}` },
    ])
    await page.keyboard.press('Escape')
    await expect(editor).toBeHidden()
  }
})

test('onboarding, workout with test set, finish', async ({ page }) => {
  await onboard(page)
  await expect(page.getByText('Woche 1/5 · Einheit 1/3')).toBeVisible()

  // the exercise info sheet plays the animation (3D clip, or the 2D fallback where it cannot play)
  await page.getByRole('link', { name: 'Plan' }).click()
  await openAllPlanDays(page)
  await page.getByRole('button', { name: /^Infos zu/ }).first().click()
  await expectAnimation(page)
  await page.getByRole('button', { name: 'Schließen' }).click()
  await page.getByRole('link', { name: 'Heute' }).click()

  await page.getByRole('button', { name: 'Training starten', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Training starten' }).click()
  await expect(page).toHaveURL(/#\/training/)

  const first = page.locator('[data-slot="card"]').first()
  await first.getByLabel('Gewicht Satz T').fill('60')
  await first.getByLabel('Wiederholungen Satz T').fill('10')
  await first.getByRole('button', { name: 'Satz T abhaken' }).click()

  // the test set calibrates the next set and starts the rest timer
  await expect(first.getByLabel('Gewicht Satz 1')).toHaveAttribute('placeholder', /\d/)
  await expect(page.getByTestId('workout.timer')).toBeVisible()
  await first.getByRole('button', { name: 'Satz 1 abhaken' }).click()

  await page.getByRole('button', { name: 'Fertig' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  await expect(page.getByText('Woche 1/5 · Einheit 2/3')).toBeVisible()

  // the first workout lights the daily flame and celebrates it once
  const party = page.getByRole('dialog').filter({ hasText: 'Deine Flamme brennt' })
  await expect(party).toBeVisible()
  await party.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByRole('link', { name: /Tages-Flamme: 1 Tag/ })).toBeVisible()

  // survives a reload (persisted)
  await page.reload()
  await expect(page.getByText('Woche 1/5 · Einheit 2/3')).toBeVisible()
  await page.getByRole('link', { name: 'Fortschritt' }).click()

  // body graphic: tapping a muscle opens its detail sheet; recovery mode recolors it
  const figure = page.getByRole('group', { name: 'Körpergrafik der trainierten Muskeln' })
  await figure.getByRole('button', { name: /^Brust:/ }).focus()
  await page.keyboard.press('Enter')
  await expect(page.getByRole('dialog', { name: 'Brust' })).toBeVisible()
  await page.getByRole('button', { name: 'Schließen' }).click()
  await page.getByRole('radio', { name: 'Erholung' }).click()
  await expect(figure.getByRole('button', { name: /^Brust: (Belastet|Erholt sich|Keine Daten)$/ })).toBeVisible()

  await page.getByRole('radio', { name: 'Verlauf' }).click()
  await expect(page.getByText('Ganzkörper A').first()).toBeVisible()
})

test('mobility: the player shows the move animation', async ({ page }) => {
  await onboard(page)
  await page.goto('/#/mobility')
  await page.getByRole('button', { name: /^Morgenroutine/ }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog.getByRole('heading', { name: 'Katze-Kuh' })).toBeVisible()
  await expectAnimation(dialog)
  await dialog.getByRole('button', { name: 'Weiter' }).click()
  await expect(dialog.getByRole('heading', { name: 'Kindhaltung mit Seitneigung' })).toBeVisible()
  await expectAnimation(dialog)
})

test('flames: 15 minutes of cardio light the flame, achievements page and weekly goal', async ({ page }) => {
  await onboard(page)
  await expect(page.getByText('Zünde deine Flamme')).toBeVisible()
  await page.getByTestId('today.move').click()
  await page.getByRole('link', { name: /^Cardio/ }).click()
  // 30 minutes by default, down to 15
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Dauer verringern' }).click()
  await page.getByRole('button', { name: 'Eintragen' }).click()
  const party = page.getByRole('dialog').filter({ hasText: 'Deine Flamme brennt' })
  await expect(party).toBeVisible()
  await party.getByRole('button', { name: 'Weiter' }).click()

  await page.goto('/#/erfolge')
  await expect(page.getByRole('heading', { name: 'Flammen und Erfolge' })).toBeVisible()
  await expect(page.getByText('Heute erledigt, deine Flamme brennt.')).toBeVisible()
  await expect(page.getByText('Diese Woche: 1 von 3 aktiven Tagen')).toBeVisible()
  await page.getByRole('button', { name: 'Wochenziel in aktiven Tagen verringern' }).click()
  await page.getByRole('button', { name: 'Wochenziel in aktiven Tagen verringern' }).click()
  // reaching the weekly goal is celebrated (the modal sheet hides the page from assistive tech meanwhile)
  const week = page.getByRole('dialog', { name: 'Wochenziel geschafft' })
  await expect(week.getByText('Woche in Folge')).toBeVisible()
  await week.getByRole('button', { name: 'Weiter' }).click()
  await expect(page.getByRole('main').getByRole('heading', { name: 'Wochenziel geschafft' })).toBeVisible()
  await page.getByRole('button', { name: /Feuerfest/ }).click()
  await expect(page.getByRole('dialog').getByText('Tages-Flamme von 3 Tagen')).toBeVisible()
})

test('friends: invite link, see the flame of the friend, shared goal challenge', async ({ page, browser }) => {
  const a = page
  await onboard(a)
  await a.goto('/#/freunde')
  const code = (await a.getByText(/^[A-Z2-9]{8}$/).textContent())!

  // B opens A's link, accepts and lights the flame with cardio
  const ctx = await browser.newContext(test.info().project.use)
  await ownAddress(ctx)
  const b = await ctx.newPage()
  await onboard(b)
  await b.goto(`/#/einladung/${code}`)
  await expect(b.getByText('Testi lädt dich ein.')).toBeVisible()
  await b.getByRole('button', { name: 'Annehmen' }).click()
  await expect(b.getByRole('heading', { name: 'Freunde', exact: true })).toBeVisible()
  await expect(b.getByRole('button', { name: /Testi/ })).toBeVisible()
  await b.goto('/#/cardio')
  await b.getByRole('button', { name: 'Eintragen' }).click()
  await b.getByRole('dialog').getByRole('button', { name: 'Weiter' }).click()

  // A sees B active today once B's upload is through
  await expect(async () => {
    await a.reload()
    await expect(a.getByText(/heute aktiv/)).toBeVisible({ timeout: 1000 })
  }).toPass({ timeout: 15_000 })

  // A starts a shared goal with B: B's active day already counts
  await a.getByRole('radio', { name: 'Challenges' }).click()
  await a.getByRole('button', { name: 'Challenge starten' }).click()
  const sheet = a.getByRole('dialog')
  await sheet.getByRole('button', { name: 'Testi' }).click()
  await sheet.getByRole('button', { name: 'Starten' }).click()
  await expect(a.getByRole('dialog').getByText('1 von 10 aktive Tage')).toBeVisible()

  await b.goto('/#/freunde')
  await b.getByRole('radio', { name: 'Challenges' }).click()
  await expect(b.getByText('Zusammen 10 aktive Tage')).toBeVisible()
  await ctx.close()
})

test('today: change the training days in the week strip', async ({ page }) => {
  await onboard(page)
  await expect(page.getByText('Woche 1/5 · Einheit 1/3')).toBeVisible()
  // the card keeps its height when editing starts, nothing below jumps
  const card = page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Diese Woche' }) })
  const before = (await card.boundingBox())!.height
  await page.getByRole('button', { name: 'Trainingstage ändern' }).click()
  await expect(page.getByRole('button', { name: 'Fertig' })).toBeVisible()
  expect((await card.boundingBox())!.height).toBe(before)
  // same number of days: only the weekdays move, the plan stays
  const days = page.getByRole('button', { name: /: Trainingstag$/ })
  const on = await days.evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed') === 'true'))
  await days.nth(on.indexOf(true)).click()
  await days.nth(on.indexOf(false)).click()
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Trainingstage gespeichert' })).toBeVisible()
  await expect(page.getByText('Woche 1/5 · Einheit 1/3')).toBeVisible()

  // one more day rebuilds the plan after a confirmation
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Trainingstage ändern' }).click()
  const now = await days.evaluateAll((els) => els.map((e) => e.getAttribute('aria-pressed') === 'true'))
  await days.nth(now.indexOf(false)).click()
  await page.getByRole('button', { name: 'Fertig' }).click()
  await expect(page.getByText('Woche 1/5 · Einheit 1/4')).toBeVisible()
})

test('today: the crystal ball names the next exercise; a tap plays and pauses it and starts nothing', async ({ page }) => {
  await onboard(page)
  const ball = page.getByTestId('today.ball')
  await expect(ball).toBeVisible()
  // reduced motion (the suite's default): it starts paused on the poster
  await expect(ball).toHaveAttribute('aria-pressed', 'true')
  await expect(ball).toHaveAttribute('aria-label', /^Animation abspielen: \S.+/)
  const name = (await ball.getAttribute('aria-label'))!.replace('Animation abspielen: ', '')
  // it is the first exercise of today's session
  await page.getByTestId('today.plan.toggle').click()
  await expect(page.locator('#today-plan-slots > div').first()).toContainText(name)
  // inside the plan box, at its top right edge
  const [b, card] = await Promise.all([ball.boundingBox(), page.getByTestId('today.start').locator('xpath=ancestor::*[@data-slot="card"]').boundingBox()])
  expect(b!.width).toBeGreaterThanOrEqual(70)
  expect(b!.x + b!.width).toBeGreaterThan(card!.x + card!.width - 20)
  await ball.click()
  await expect(ball).toHaveAttribute('aria-pressed', 'false')
  await expect(ball).toHaveAttribute('aria-label', `Animation anhalten: ${name}`)
  await expect(ball).toHaveAttribute('data-motion', 'playing')
  await ball.click()
  await expect(ball).toHaveAttribute('aria-pressed', 'true')
  await expect(ball).toHaveAttribute('data-motion', 'paused')
  // "Training starten" starts the workout, the ball does not
  await expect(page.getByTestId('checkin')).toHaveCount(0)
  await expect(page).not.toHaveURL(/#\/training/)
})

test('today: the plan box opens and closes, and the state survives a reload', async ({ page }) => {
  await onboard(page)
  const toggle = page.getByTestId('today.plan.toggle')
  const slots = page.locator('#today-plan-slots > div')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(slots).toHaveCount(0)
  // closed: one line with two names and "+n"
  const summary = page.getByText(/^[^,]+, [^,]+ \+\d+$/)
  await expect(summary).toBeVisible()
  // the "+n" is a span of its own that never shrinks, and it counts the slots of the day (like the meta line)
  const more = summary.locator('span').last()
  await expect(more).toHaveText(/^\s*\+\d+$/)
  const box = (await more.boundingBox())!
  const row = (await summary.boundingBox())!
  expect(box.x + box.width).toBeLessThanOrEqual(row.x + row.width + 1)
  const metaCount = Number((await page.getByText(/^\d+ Übungen · ca\./).innerText()).match(/^(\d+)/)![1])
  expect(2 + Number((await more.innerText()).trim().slice(1))).toBe(metaCount)

  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  // all slots of the day, not only the first four
  expect(await slots.count()).toBeGreaterThan(4)
  await page.reload()
  await expect(page.getByTestId('today.plan.toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(slots.first()).toBeVisible()

  await page.getByTestId('today.plan.toggle').click()
  await expect(slots).toHaveCount(0)
  await page.reload()
  await expect(page.getByTestId('today.plan.toggle')).toHaveAttribute('aria-expanded', 'false')

  // the calorie box works the same way and keeps its own state
  const kcal = page.getByTestId('today.kcal.toggle')
  await expect(kcal).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByText('Protein', { exact: true })).toHaveCount(0)
  await kcal.click()
  await expect(page.getByText('Protein', { exact: true })).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('today.kcal.toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('today.plan.toggle')).toHaveAttribute('aria-expanded', 'false')
})

for (const width of [390, 320]) {
  test(`nutrition: the four meals sit 2 x 2 at ${width} px without overflow`, async ({ page }) => {
    await onboard(page)
    await page.setViewportSize({ width, height: 800 })
    await page.getByRole('link', { name: 'Ernährung' }).click()
    const meals = ['fruehstueck', 'mittag', 'abend', 'snack']
    const tile = (m: string) => page.locator('[data-slot="card"]').filter({ has: page.getByTestId(`nutrition.meal.${m}.toggle`) })
    const box = async (m: string) => (await tile(m).boundingBox())!
    const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)

    await expect(tile('snack')).toBeVisible()
    const [a, b, c, d] = await Promise.all(meals.map(box))
    expect(Math.abs(a.y - b.y)).toBeLessThan(2)
    expect(Math.abs(c.y - d.y)).toBeLessThan(2)
    expect(c.y).toBeGreaterThan(a.y + a.height - 1)
    expect(Math.abs(a.x - c.x)).toBeLessThan(2)
    expect(b.x).toBeGreaterThan(a.x + a.width - 1)
    expect(b.x + b.width).toBeLessThanOrEqual(width)
    expect(await noOverflow()).toBe(true)
    // closed tiles carry the name, kcal, the count and a 44 px add button
    await expect(tile('mittag')).toContainText('Mittagessen')
    await expect(tile('mittag')).toContainText('0 kcal')
    await expect(tile('mittag')).toContainText('0 Einträge')
    for (const m of meals) {
      const add = (await page.getByTestId(`nutrition.meal.${m}.add`).boundingBox())!
      expect(add.width).toBeGreaterThanOrEqual(44)
      expect(add.height).toBeGreaterThanOrEqual(44)
      const toggle = (await page.getByTestId(`nutrition.meal.${m}.toggle`).boundingBox())!
      expect(toggle.height).toBeGreaterThanOrEqual(44)
    }

    // adding food opens that meal: it takes both columns and shows its entry, still without overflow
    await page.getByTestId('nutrition.meal.mittag.add').click()
    await page.getByRole('radio', { name: 'Text', exact: true }).click()
    await page.getByLabel('Mahlzeit als Text').fill('200g Reis')
    await page.getByTestId('nutrition.add.text.confirm').click()
    await expect(page.getByTestId('nutrition.meal.mittag.toggle')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByTestId('nutrition.entry')).toHaveCount(1)
    expect((await box('mittag')).width).toBeGreaterThan(width - 40)
    expect(await noOverflow()).toBe(true)
    // and closes again
    await page.getByTestId('nutrition.meal.mittag.toggle').click()
    await expect(page.getByTestId('nutrition.entry')).toHaveCount(0)
    await expect(tile('mittag')).toContainText('1 Eintrag')

    // the order stays Frühstück, Mittag, Abend, Snack (DOM and on screen, top to bottom, left to right) and no cell stays
    // empty: an open meal takes a row, a closed one without a partner is a wide tile
    const layout = async (expectedWide: boolean[]) => {
      for (const m of meals) await expect(tile(m)).toBeVisible()
      const boxes = await Promise.all(meals.map(box))
      // visual order = meal order
      const visual = boxes.map((b, i) => ({ i, y: Math.round(b.y), x: b.x })).sort((p, q) => p.y - q.y || p.x - q.x)
      expect(visual.map((v) => v.i)).toEqual([0, 1, 2, 3])
      // DOM order = meal order
      const domOrder = await page.locator('[data-testid$=".toggle"][data-testid^="nutrition.meal."]').evaluateAll((els) => els.map((e) => e.getAttribute('data-testid')))
      expect(domOrder).toEqual(meals.map((m) => `nutrition.meal.${m}.toggle`))
      // every row is full
      const rows = new Map<number, number>()
      for (const b of boxes) rows.set(Math.round(b.y), (rows.get(Math.round(b.y)) ?? 0) + b.width)
      for (const w of rows.values()) expect(w).toBeGreaterThanOrEqual(width - 41)
      expect(boxes.map((b) => b.width > width * 0.7)).toEqual(expectedWide)
      expect(await noOverflow()).toBe(true)
    }
    // Mittag is open (it has the entry): Frühstück wide, Mittag wide, Abend | Snack
    await page.getByTestId('nutrition.meal.mittag.toggle').click()
    await layout([true, true, false, false])
    await page.getByTestId('nutrition.meal.mittag.toggle').click()
    await layout([false, false, false, false])
    await page.getByTestId('nutrition.meal.snack.toggle').click()
    await layout([false, false, true, true])
    await page.getByTestId('nutrition.meal.snack.toggle').click()
    await page.getByTestId('nutrition.meal.abend.toggle').click()
    await layout([false, false, true, true])
    await page.getByTestId('nutrition.meal.abend.toggle').click()
    await layout([false, false, false, false])

    // "Wie gestern": yesterday's snack is offered on the closed tile of an empty snack today
    await page.getByTestId('nutrition.day.prev').click()
    await page.getByTestId('nutrition.meal.snack.add').click()
    await page.getByRole('radio', { name: 'Text', exact: true }).click()
    await page.getByLabel('Mahlzeit als Text').fill('250g Skyr')
    await page.getByTestId('nutrition.add.text.confirm').click()
    await expect(page.getByTestId('nutrition.meal.snack.toggle')).toHaveAttribute('aria-expanded', 'true')
    await page.getByTestId('nutrition.meal.snack.toggle').click()
    await page.getByTestId('nutrition.day.next').click()
    const yesterday = tile('snack').getByRole('button', { name: /^Wie gestern \(\d+ kcal\)$/ })
    await expect(yesterday).toBeVisible()
    expect((await yesterday.boundingBox())!.height).toBeGreaterThanOrEqual(44)
    expect(await noOverflow()).toBe(true)
    await yesterday.click()
    await expect(page.getByTestId('nutrition.meal.snack.toggle')).toHaveAttribute('aria-expanded', 'true')
    await expect(page.getByTestId('nutrition.entry')).toHaveCount(1)
    expect(await noOverflow()).toBe(true)
  })
}

test.describe('crystal ball motion', () => {
  test.use({ reducedMotion: 'no-preference' })

  test('the clip in the ball loops past 5 seconds; a tap pauses it, a second tap plays it again', async ({ page, browserName }) => {
    test.setTimeout(Math.max(60_000, test.info().project.timeout))
    await onboard(page)
    // WebKitGTK on the Linux CI answers canPlayType for H.264, but without the GStreamer decoders the clock never
    // moves (CI run 48881088228): there only the states are checked, real WebKit and Chrome check the playback too
    const clips = (await playsClips(page)) && !(process.platform === 'linux' && browserName === 'webkit')
    const ball = page.getByTestId('today.ball')
    // the ball itself never moves (no float); data-motion is the state of the clip inside it
    expect(await ball.evaluate((el) => getComputedStyle(el).animationName)).toBe('none')
    await expect(ball).toHaveAttribute('data-motion', 'playing')
    await expect(ball).toHaveAttribute('aria-pressed', 'false')
    // a browser with H.264 or HEVC plays the clip as a <video>; one without (Chromium on Linux) shows the 2D animation
    const video = ball.locator('video')
    const media = clips ? video : ball.locator('[data-state]')
    if (clips) await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).readyState)).toBeGreaterThanOrEqual(2)
    await page.waitForTimeout(6_000)
    await expect(ball).toHaveAttribute('data-motion', 'playing')
    await expect(media).toHaveAttribute('data-state', 'playing')
    if (clips) {
      const t = await video.evaluate((v) => (v as HTMLVideoElement).currentTime)
      await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).currentTime)).not.toBe(t)
    }
    await ball.click()
    await expect(ball).toHaveAttribute('aria-pressed', 'true')
    await expect(media).toHaveAttribute('data-state', 'paused')
    if (clips) await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(true)
    await ball.click()
    await expect(ball).toHaveAttribute('aria-pressed', 'false')
    await expect(media).toHaveAttribute('data-state', 'playing')
    if (clips) await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(false)
    await expect(page.getByTestId('checkin')).toHaveCount(0)
    // the choice is not stored: back on "Heute" after another page it plays again
    await ball.click()
    await expect(ball).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('link', { name: 'Plan' }).click()
    await page.getByRole('link', { name: 'Heute' }).click()
    await expect(page.getByTestId('today.ball')).toHaveAttribute('aria-pressed', 'false')
  })
})

test('crystal ball: with reduced motion the clip starts paused on its poster, and a tap plays it', async ({ page }) => {
  await onboard(page)
  const clips = await playsClips(page)
  const ball = page.getByTestId('today.ball')
  await expect(ball).toBeVisible()
  await expect(ball).toHaveAttribute('data-motion', 'paused')
  await expect(ball).toHaveAttribute('aria-pressed', 'true')
  if (clips) {
    const video = ball.locator('video')
    await expect(video).toHaveAttribute('poster', /\/anim3d\/.+\.jpg\?v=/)
    expect(await video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(true)
    await ball.click()
    await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).paused)).toBe(false)
  } else {
    await ball.click()
  }
  await expect(ball).toHaveAttribute('data-motion', 'playing')
  await expect(ball).toHaveAttribute('aria-pressed', 'false')
})

test('plan: the day cards are closed by default, open and close, keep their state, and do not overflow at 320 px', async ({ page }) => {
  await onboard(page)
  await page.setViewportSize({ width: 320, height: 800 })
  await page.getByRole('link', { name: 'Plan' }).click()
  const toggles = page.getByTestId('plan.day.toggle')
  await expect(toggles.first()).toBeVisible()
  expect(await toggles.count()).toBeGreaterThanOrEqual(3)
  const n = await toggles.count()
  const rows = page.locator('.list-row')
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
  for (let i = 0; i < n; i++) await expect(toggles.nth(i)).toHaveAttribute('aria-expanded', 'false')
  await expect(rows).toHaveCount(0)
  // closed: name, meta and one small icon box per exercise, in slot order, each named for screen readers
  const first = page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Ganzkörper A' }) })
  await expect(first).toBeVisible()
  await expect(first).toContainText(/\d+ Übungen · ca\. \d+ min/)
  const count = Number((await first.innerText()).match(/(\d+) Übungen/)![1])
  const boxes = first.getByTestId('plan.day.icons').getByRole('img')
  await expect(boxes).toHaveCount(count)
  for (let i = 0; i < count; i++) {
    expect(await boxes.nth(i).getAttribute('aria-label')).toBeTruthy()
    expect(await boxes.nth(i).getAttribute('title')).toBe(await boxes.nth(i).getAttribute('aria-label'))
    expect((await boxes.nth(i).boundingBox())!.width).toBeGreaterThanOrEqual(36)
    // each box really draws an icon (a mask image)
    expect(await boxes.nth(i).locator('[data-icon]').first().getAttribute('data-icon')).toMatch(/icons\/exercise\/\w+\.svg$|^dumbbell$/)
  }
  expect(await noOverflow()).toBe(true)
  for (let i = 0; i < n; i++) expect((await toggles.nth(i).boundingBox())!.height).toBeGreaterThanOrEqual(44)

  // open the first day: all slots with their edit controls, the others stay closed
  await toggles.first().click()
  await expect(toggles.first()).toHaveAttribute('aria-expanded', 'true')
  expect(await first.locator('.list-row').count()).toBeGreaterThan(4)
  await expect(first.getByRole('button', { name: 'Übung hinzufügen' })).toBeVisible()
  await expect(first.getByTestId('plan.day.icons')).toHaveCount(0)
  await expect(toggles.nth(1)).toHaveAttribute('aria-expanded', 'false')
  expect(await noOverflow()).toBe(true)

  // the state survives a reload, per day
  await page.reload()
  await expect(toggles.first()).toHaveAttribute('aria-expanded', 'true')
  await expect(toggles.nth(1)).toHaveAttribute('aria-expanded', 'false')
  await toggles.first().click()
  await expect(rows).toHaveCount(0)
  await page.reload()
  await expect(toggles.first()).toHaveAttribute('aria-expanded', 'false')
})

test('plan: the RIR explanation is behind a switch, closed by default, and keeps its state', async ({ page }) => {
  await onboard(page)
  await page.getByRole('link', { name: 'Plan' }).click()
  const toggle = page.getByTestId('plan.rirInfo.toggle')
  const text = page.getByText(/^RIR = Wiederholungen in Reserve/)
  // the week chips stay visible
  for (const w of ['W1', 'W2', 'W3', 'W4', 'W5']) await expect(page.getByText(w, { exact: true })).toBeVisible()
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(text).toHaveCount(0)
  await toggle.click()
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  await expect(text).toBeVisible()
  await page.reload()
  await expect(page.getByTestId('plan.rirInfo.toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(text).toBeVisible()
  await page.getByTestId('plan.rirInfo.toggle').click()
  await expect(text).toHaveCount(0)
})

test('progress calendar: each type has a symbol, and the day names its types', async ({ page }) => {
  await onboard(page)
  // one day with strength, mobility and cardio, one with only mobility (the app's own date logic: local day)
  await page.evaluate(() => {
    const day = (back: number) => {
      const n = new Date()
      n.setDate(n.getDate() - back)
      return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, '0')}-${String(n.getDate()).padStart(2, '0')}`
    }
    const raw = JSON.parse(localStorage.getItem('zyklus-v1')!)
    const d = day(0)
    raw.state.sessions.push({ id: 's-cal', mesoId: raw.state.meso.id, planDayId: raw.state.meso.days[0].id, dayName: 'A', week: 0, deload: false, date: d, startedAt: `${d}T08:00:00.000Z`, finishedAt: `${d}T09:00:00.000Z`, exercises: [] })
    raw.state.mobility.push({ id: 'm-cal', date: d, routineId: 'x', minutes: 10 }, { id: 'm-cal2', date: d, routineId: 'x', minutes: 10 })
    raw.state.cardio.push({ id: 'c-cal', date: d, activityId: 'laufen', minutes: 20, intensity: 2, kcal: 150 })
    localStorage.setItem('zyklus-v1', JSON.stringify(raw))
  })
  await page.goto('/#/fortschritt')
  await page.reload()
  // the flame celebration for the seeded day (if it shows) hides the page from assistive tech
  const party = page.getByRole('dialog', { name: 'Deine Flamme brennt' })
  await party.waitFor({ timeout: 4000 }).then(() => party.getByRole('button', { name: 'Weiter' }).click(), () => undefined)
  // every cell has a label with the full date; today's says so
  await expect(page.locator('.cal [role="img"]')).toHaveCount(42)
  await expect(page.locator('.cal [role="img"]').filter({ hasText: /^\d+$/ }).first()).toHaveAttribute('aria-label', /20\d\d/)
  await expect(page.locator('.cal [role="img"][aria-label*=", heute"]')).toHaveCount(1)
  const cell = page.getByRole('img', { name: /, heute: Krafttraining, Mobility, Cardio$/ })
  await expect(cell).toBeVisible()
  // three symbols (not only three dots), each one an svg
  expect(await cell.locator('svg').count()).toBe(3)
  // the legend carries the same symbols
  for (const name of ['Krafttraining', 'Mobility', 'Cardio']) await expect(page.locator('div', { has: page.locator('svg') }).getByText(name, { exact: true }).first()).toBeVisible()
  // and they fit the smallest cell, at 320 px
  await page.setViewportSize({ width: 320, height: 800 })
  const box = (await cell.boundingBox())!
  const symbols = await cell.locator('svg').evaluateAll((els) => els.map((e) => e.getBoundingClientRect()))
  for (const r of symbols) {
    expect(r.width).toBeGreaterThanOrEqual(9)
    expect(r.left).toBeGreaterThanOrEqual(box.x - 1)
    expect(r.right).toBeLessThanOrEqual(box.x + box.width + 1)
  }
})

test('today: the quick tiles draw the home icons', async ({ page }) => {
  await onboard(page)
  for (const name of ['weight', 'move', 'history']) {
    const icon = page.locator(`[data-icon="./icons/home/${name}.svg"]`)
    await expect(icon).toBeVisible()
    expect((await icon.boundingBox())!.width).toBeGreaterThanOrEqual(20)
    // the file is really served (a mask image that 404s would draw nothing)
    const res = await page.request.get(`/icons/home/${name}.svg`)
    expect(res.ok()).toBe(true)
  }
  // mobility and cardio share a tile: it opens a choice, and the history tile opens the history tab
  await page.getByTestId('today.move').click()
  await expect(page.getByTestId('today.move.mobility')).toBeVisible()
  await page.getByTestId('today.move.cardio').click()
  await expect(page).toHaveURL(/#\/cardio/)
  await page.goBack()
  await page.getByTestId('today.history').click()
  await expect(page.getByRole('radio', { name: 'Verlauf' })).toBeChecked()
})

async function startWorkout(page: import('@playwright/test').Page) {
  await onboard(page)
  await page.getByRole('button', { name: 'Training starten', exact: true }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Training starten' }).click()
  await expect(page).toHaveURL(/#\/training/)
  await expect(page.getByTestId('workout.exercise').first()).toBeVisible()
}

/** Fill a row of the workout (weight, reps) and check it off. */
async function checkSet(row: import('@playwright/test').Locator) {
  const weight = row.getByTestId('workout.set.weight')
  if (!(await weight.inputValue())) await weight.fill('40')
  const reps = row.getByTestId('workout.set.reps')
  if (!(await reps.inputValue())) await reps.fill('10')
  await row.getByTestId('workout.set.done').click()
}

test('workout: every set that is checked off starts the rest timer', async ({ page }) => {
  test.setTimeout(Math.max(90_000, test.info().project.timeout))
  await startWorkout(page)
  const timer = page.getByTestId('workout.timer')
  for (let e = 0; e < 2; e++) {
    const card = page.getByTestId('workout.exercise').nth(e)
    const rows = card.getByTestId('workout.set')
    for (let i = 0, n = await rows.count(); i < n; i++) {
      const row = rows.nth(i)
      const warm = (await row.getAttribute('data-set-kind')) === 'aufwaermen'
      await checkSet(row)
      await expect(timer, `exercise ${e + 1}, set ${i + 1}`).toBeVisible()
      // a warm-up rests 60 s, the other sets the rest time of the slot
      if (warm) await expect(timer).toContainText(/^[^\d]*(1:00|0:5\d)/)
      await page.getByTestId('workout.timer.skip').click()
      await expect(timer).toHaveCount(0)
    }
  }
})

test('workout: exercise cards and the swap list show the exercise icon', async ({ page }) => {
  await startWorkout(page)
  const cards = page.getByTestId('workout.exercise')
  const n = await cards.count()
  expect(n).toBeGreaterThan(3)
  await expect(page.getByTestId('workout.exercise.icon')).toHaveCount(n)
  for (let i = 0; i < n; i++) {
    const icon = cards.nth(i).getByTestId('workout.exercise.icon')
    await expect(icon.locator('[data-icon]')).toHaveCount(1)
    expect((await icon.boundingBox())!.width).toBeGreaterThanOrEqual(36)
  }
  await cards.first().getByTestId('workout.exercise.swap').click()
  const sheet = page.getByTestId('workout.swap.sheet')
  await expect(sheet).toBeVisible()
  const options = sheet.locator('button.list-row')
  const count = await options.count()
  expect(count).toBeGreaterThan(0)
  for (let i = 0; i < count; i++) await expect(options.nth(i).locator('[data-icon]')).toHaveCount(1)
})

test('workout: focus mode shows only the current exercise, moves on, survives a reload and leaves with Escape', async ({ page }) => {
  test.setTimeout(Math.max(90_000, test.info().project.timeout))
  await startWorkout(page)
  const names = await page.getByTestId('workout.exercise').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  await expect(page.getByTestId('workout.mainTimer')).toBeVisible()
  await page.getByTestId('workout.focus.start').click()

  const dialog = page.getByTestId('workout.focus')
  await expect(dialog).toBeVisible()
  await expect(dialog).toHaveAttribute('aria-modal', 'true')
  // vignette over the page, the page behind is inert, the timers stay on top
  expect(await dialog.evaluate((el) => getComputedStyle(el).backgroundImage)).toContain('radial-gradient')
  expect(await page.locator('.page').evaluate((el) => el.hasAttribute('inert'))).toBe(true)
  await expect(page.getByTestId('workout.mainTimer')).toHaveCount(1)
  await expect(dialog.getByTestId('workout.mainTimer')).toBeVisible()
  expect((await page.getByTestId('workout.focus.exit').boundingBox())!.height).toBeGreaterThanOrEqual(44)

  const stage = page.getByTestId('workout.focus.stage')
  await expect(stage.getByTestId('workout.exercise')).toHaveCount(1)
  await expect(stage.getByTestId('workout.exercise')).toHaveAttribute('aria-label', names[0]!)

  // checking a set shows the rest timer inside focus mode
  await checkSet(stage.getByTestId('workout.set').first())
  const restBar = page.getByTestId('workout.timer')
  await expect(restBar).toBeVisible()
  // it sits on top of the overlay, not hidden behind it
  expect(await restBar.evaluate((el) => {
    const r = el.getBoundingClientRect()
    return !!document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)?.closest('.timer-bar')
  })).toBe(true)
  await page.getByTestId('workout.timer.skip').click()

  // a reload keeps focus mode while the session runs
  await page.reload()
  await expect(page.getByTestId('workout.focus')).toBeVisible()
  await expect(stage.getByTestId('workout.exercise')).toHaveAttribute('aria-label', names[0]!)

  // the last set of the group moves focus on to the next exercise
  const rows = stage.getByTestId('workout.set')
  for (let i = 0, n = await rows.count(); i < n; i++) {
    if ((await rows.nth(i).getByTestId('workout.set.done').getAttribute('aria-pressed')) !== 'true') await checkSet(rows.nth(i))
    if (await page.getByTestId('workout.timer').count()) await page.getByTestId('workout.timer.skip').click()
  }
  await expect(stage.getByTestId('workout.exercise')).toHaveCount(1)
  await expect(stage.getByTestId('workout.exercise')).toHaveAttribute('aria-label', names[1]!)

  // Escape leaves; the page is usable again and the choice is forgotten
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('workout.focus')).toHaveCount(0)
  expect(await page.locator('.page').evaluate((el) => el.hasAttribute('inert'))).toBe(false)
  await page.reload()
  await expect(page.getByTestId('workout.focus')).toHaveCount(0)

  // and the button leaves, too
  await page.getByTestId('workout.focus.start').click()
  await expect(page.getByTestId('workout.focus')).toBeVisible()
  await page.getByTestId('workout.focus.exit').click()
  await expect(page.getByTestId('workout.focus')).toHaveCount(0)

  // the browser's back leaves focus mode, too, and stays on the workout
  await page.getByTestId('workout.focus.start').click()
  await expect(page.getByTestId('workout.focus')).toBeVisible()
  await page.goBack()
  await expect(page.getByTestId('workout.focus')).toHaveCount(0)
  await expect(page).toHaveURL(/#\/training/)
})

test('workout: focus mode steps back and forward, undoes a check, and only auto-advances when the last set is checked there', async ({ page }) => {
  test.setTimeout(Math.max(90_000, test.info().project.timeout))
  await startWorkout(page)
  const names = await page.getByTestId('workout.exercise').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')))
  await page.getByTestId('workout.focus.start').click()
  const stage = page.getByTestId('workout.focus.stage')
  const counter = page.getByTestId('workout.focus.counter')
  const prev = page.getByTestId('workout.focus.prev')
  const next = page.getByTestId('workout.focus.next')
  await expect(counter).toContainText('Übung 1 von')
  await expect(prev).toBeDisabled()
  for (const b of [prev, next]) expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expect(prev).toHaveAttribute('aria-label', 'Vorherige Übung')
  await expect(next).toHaveAttribute('aria-label', 'Nächste Übung')

  // check every set of the first group: focus moves on by itself
  const check = async (n: number) => {
    const rows = stage.getByTestId('workout.set')
    for (let i = 0, c = await rows.count(); i < c; i++) {
      if ((await rows.nth(i).getByTestId('workout.set.done').getAttribute('aria-pressed')) !== 'true') await checkSet(rows.nth(i))
      if (await page.getByTestId('workout.timer').count()) await page.getByTestId('workout.timer.skip').click()
    }
    await expect(counter).toContainText(`Übung ${n} von`)
  }
  await check(2)
  await expect(stage.getByTestId('workout.exercise')).toHaveAttribute('aria-label', names[1]!)

  // back: undo the last check of the first group (it stays on this group when checked again)
  await prev.click()
  await expect(counter).toContainText('Übung 1 von')
  await expect(stage.getByRole('heading', { level: 3 })).toBeFocused()
  const rows = stage.getByTestId('workout.set')
  const lastDone = rows.last().getByTestId('workout.set.done')
  await expect(lastDone).toHaveAttribute('aria-pressed', 'true')
  await lastDone.click()
  await expect(lastDone).toHaveAttribute('aria-pressed', 'false')
  if (await page.getByTestId('workout.timer').count()) await page.getByTestId('workout.timer.skip').click()
  await lastDone.click()
  await expect(lastDone).toHaveAttribute('aria-pressed', 'true')
  // moved by hand in this group: no auto-advance
  await page.waitForTimeout(600)
  await expect(counter).toContainText('Übung 1 von')

  // forward and skip a group (machine taken): the third exercise, without touching the second
  await next.click()
  await expect(counter).toContainText('Übung 2 von')
  await next.click()
  await expect(counter).toContainText('Übung 3 von')
  await expect(stage.getByTestId('workout.exercise')).toHaveAttribute('aria-label', names[2]!)
  await expect(prev).toBeEnabled()
})

test('workout: in focus mode a sheet on top keeps its own Tab loop', async ({ page }) => {
  await startWorkout(page)
  await page.getByTestId('workout.focus.start').click()
  await page.getByTestId('workout.focus.stage').getByTestId('workout.exercise.swap').click()
  const sheet = page.getByTestId('workout.swap.sheet')
  await expect(sheet).toBeVisible()
  const seen = new Set<string>()
  for (let i = 0; i < 16; i++) {
    await page.keyboard.press('Tab')
    seen.add(await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null
      const inSheet = !!el?.closest('[data-slot="sheet-content"]')
      return `${inSheet ? 'sheet' : 'outside'}:${el?.getAttribute('data-testid') ?? el?.textContent?.trim().slice(0, 30) ?? ''}`
    }))
  }
  // Tab stays inside the sheet, and reaches its close button and the options
  expect([...seen].every((x) => x.startsWith('sheet:'))).toBe(true)
  expect(seen.has('sheet:sheet.close')).toBe(true)
  expect([...seen].filter((x) => !x.endsWith('sheet.close')).length).toBeGreaterThan(2)
  // Escape closes the sheet first, and focus mode stays
  await page.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  await expect(page.getByTestId('workout.focus')).toBeVisible()
})

test('workout: the rest announcement is one live region, and toggling focus mode does not re-fire the end of a rest', async ({ page }) => {
  test.setTimeout(Math.max(90_000, test.info().project.timeout))
  await page.context().addInitScript(() => {
    const w = window as unknown as { __vibrations: number }
    w.__vibrations = 0
    Object.defineProperty(navigator, 'vibrate', { configurable: true, value: () => ((w.__vibrations += 1), true) })
  })
  await startWorkout(page)
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('zyklus-v1')!)
    raw.state.settings.restTimerVibrate = true
    raw.state.settings.restTimerSound = false
    localStorage.setItem('zyklus-v1', JSON.stringify(raw))
  })
  await page.reload()
  await expect(page.getByTestId('workout.exercise').first()).toBeVisible()
  const announce = page.getByTestId('workout.announce')
  await expect(announce).toHaveCount(1)
  const rows = page.getByTestId('workout.exercise').first().getByTestId('workout.set')
  await checkSet(rows.nth(0))
  await expect(announce).toHaveText(/Pause: \d+ Sekunden/)
  // a second rest with the same length replaces the running one and is announced again (cleared, then set)
  await checkSet(rows.nth(1))
  await expect(announce).toHaveText(/Pause: \d+ Sekunden/)
  await expect(announce).toHaveCount(1)

  // run the rest down: the end fires once
  const timer = page.getByTestId('workout.timer')
  for (let i = 0; i < 20 && !(await timer.innerText()).includes('Los'); i++) await page.getByTestId('workout.timer.minus15').click()
  await expect(timer).toContainText('Los')
  await expect.poll(() => page.evaluate(() => (window as unknown as { __vibrations: number }).__vibrations)).toBe(1)
  await expect(announce).toHaveText('Los!')
  // toggling focus mode neither remounts the timer nor fires the end again
  await timer.evaluate((el) => el.setAttribute('data-mark', 'same'))
  await page.getByTestId('workout.focus.start').click()
  await expect(page.getByTestId('workout.focus')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByTestId('workout.focus')).toHaveCount(0)
  await expect(timer).toHaveAttribute('data-mark', 'same')
  expect(await page.evaluate(() => (window as unknown as { __vibrations: number }).__vibrations)).toBe(1)

  // a set checked while "Los!" still shows starts a new rest that the closing of the old one must not take away
  const third = rows.nth(2)
  if (await third.count()) {
    await checkSet(third)
    await expect(timer).not.toContainText('Los')
    await page.waitForTimeout(3000)
    await expect(timer).toBeVisible()
  }
})

test('workout: a forgotten session has no running clock in focus mode', async ({ page }) => {
  await startWorkout(page)
  await page.evaluate(() => {
    const raw = JSON.parse(localStorage.getItem('zyklus-v1')!)
    raw.state.active.startedAt = new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString()
    localStorage.setItem('zyklus-v1', JSON.stringify(raw))
  })
  await page.reload()
  await page.getByTestId('workout.focus.start').click()
  await expect(page.getByTestId('workout.focus')).toBeVisible()
  await expect(page.getByTestId('workout.mainTimer')).toHaveCount(0)
  await expect(page.getByTestId('workout.focus.counter')).toBeVisible()
})

test('plan: an exercise without an icon shows its short name in the box', async ({ page }) => {
  await onboard(page)
  await page.getByRole('link', { name: 'Plan' }).click()
  const toggles = page.getByTestId('plan.day.toggle')
  await toggles.first().click()
  await page.getByRole('button', { name: 'Übung hinzufügen' }).first().click()
  await page.getByRole('button', { name: 'Eigene Übung anlegen' }).click()
  await page.getByRole('dialog').getByLabel('Name').fill('Kabel-Crossover tief')
  await page.getByRole('dialog').getByRole('button', { name: 'Anlegen' }).click()
  await expect(page.getByText('Kabel-Crossover tief').first()).toBeVisible()
  await toggles.first().click()
  const box = page.getByTestId('plan.day.icons').first().getByRole('img', { name: 'Kabel-Crossover tief' })
  await expect(box).toBeVisible()
  await expect(box.locator('[data-abbr]')).toHaveText('KCT')
  await expect(box.locator('[data-icon]')).toHaveCount(0)
})

test('nutrition: the add sheet does not autofocus on touch, and stays above the keyboard', async ({ page }) => {
  // a stand-in for the on-screen keyboard: the visual viewport shrinks, the layout viewport stays (as on iOS)
  await page.addInitScript(() => {
    class FakeViewport extends EventTarget {
      height = window.innerHeight
      width = window.innerWidth
      offsetTop = 0
      offsetLeft = 0
      scale = 1
    }
    const vv = new FakeViewport()
    Object.defineProperty(window, 'visualViewport', { value: vv, configurable: true })
    ;(window as unknown as { __keyboard: (h: number) => void }).__keyboard = (h) => {
      vv.height = window.innerHeight - h
      vv.dispatchEvent(new Event('resize'))
    }
  })
  await onboard(page)
  const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches)
  await page.getByRole('link', { name: 'Ernährung' }).click()
  await page.getByTestId('nutrition.meal.fruehstueck.add').click()
  const search = page.getByTestId('nutrition.add.search')
  await expect(search).toBeVisible()
  // a touch screen: no autofocus, the person taps the field
  if (coarse) await expect(search).not.toBeFocused()

  // the keyboard comes up: the sheet sits on top of it and the field is in the visible part
  await page.evaluate(() => (window as unknown as { __keyboard: (h: number) => void }).__keyboard(380))
  await search.tap().catch(() => search.click())
  await expect(search).toBeFocused()
  const vvHeight = await page.evaluate(() => window.visualViewport!.height)
  await expect(async () => {
    const sheet = (await page.getByTestId('nutrition.add').boundingBox())!
    expect(sheet.y + sheet.height).toBeLessThanOrEqual(vvHeight + 1)
    const box = (await search.boundingBox())!
    expect(box.y).toBeGreaterThanOrEqual(0)
    expect(box.y + box.height).toBeLessThanOrEqual(vvHeight)
  }).toPass()
  // typing: the field keeps its place, the page behind does not scroll
  const scrolled = await page.evaluate(() => window.scrollY)
  await search.fill('Haferflocken')
  const box = (await search.boundingBox())!
  expect(box.y + box.height).toBeLessThanOrEqual(vvHeight)
  expect(await page.evaluate(() => window.scrollY)).toBe(scrolled)
  // the keyboard goes away: the sheet is back at the bottom
  await page.evaluate(() => (window as unknown as { __keyboard: (h: number) => void }).__keyboard(0))
  await expect(async () => {
    const sheet = (await page.getByTestId('nutrition.add').boundingBox())!
    expect(sheet.y + sheet.height).toBeGreaterThan(vvHeight + 100)
  }).toPass()
})

test('plan: switch to the Winter Arc program and back', async ({ page }) => {
  await onboard(page)
  await page.getByRole('link', { name: 'Plan' }).click()
  await expect(page.getByText('Aktiv: Automatisch')).toBeVisible()
  await page.getByRole('button', { name: 'Programm wechseln' }).click()
  const sheet = page.getByRole('dialog', { name: 'Programm' })
  await sheet.getByRole('radio', { name: 'Winter Arc' }).click()
  await expect(sheet.getByText(/Kevin Zhang/)).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await sheet.getByRole('button', { name: 'Übernehmen' }).click()

  await expect(page.getByRole('status').filter({ hasText: 'Programm gewechselt' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Winter Arc', exact: true })).toBeVisible()
  for (const day of ['Winter Arc A', 'Winter Arc B', 'Winter Arc C']) await expect(page.getByRole('heading', { name: day })).toBeVisible()
  await openAllPlanDays(page)
  await expect(page.getByText(/Klimmzüge/).first()).toBeVisible()
  await expect(page.getByText(/Pistol Squats/).first()).toBeVisible()
  await page.getByRole('button', { name: /^Infos zu Pistol Squats/ }).first().click()
  await expectAnimation(page)
  await page.getByRole('button', { name: 'Schließen' }).click()

  await page.getByRole('button', { name: 'Programm wechseln' }).click()
  await sheet.getByRole('radio', { name: 'Automatisch' }).click()
  page.once('dialog', (d) => d.accept())
  await sheet.getByRole('button', { name: 'Übernehmen' }).click()
  await expect(page.getByText('Aktiv: Automatisch')).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Ganzkörper A' })).toBeVisible()
})

test('nutrition: free text, recipe, supplements', async ({ page }) => {
  await onboard(page)
  await page.getByRole('link', { name: 'Ernährung' }).click()

  await page.getByRole('button', { name: 'Zu Frühstück hinzufügen' }).click()
  await page.getByRole('radio', { name: 'Text', exact: true }).click()
  await page.getByLabel('Mahlzeit als Text').fill('80g Haferflocken, 250g Skyr und 1 Banane')
  await page.getByRole('button', { name: '3 Lebensmittel eintragen' }).click()
  await expect(page.getByRole('button', { name: /^Skyr natur/ })).toBeVisible()

  await page.getByRole('button', { name: 'Als Rezept speichern' }).click()
  await page.getByLabel('Name').fill('Skyr-Bowl')
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()

  await page.getByRole('button', { name: 'Zu Snacks hinzufügen' }).click()
  await page.getByRole('radio', { name: 'Rezepte' }).click()
  await page.getByRole('button', { name: /^Skyr-Bowl/ }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Eintragen' }).click()
  await expect(page.getByRole('button', { name: /^Skyr natur/ })).toHaveCount(2)

  await page.getByRole('button', { name: 'Hinzufügen', exact: true }).click()
  await page.getByRole('button', { name: 'Kreatin' }).click()
  await page.getByRole('button', { name: 'Schließen' }).click()
  await page.getByRole('button', { name: /Kreatin/ }).click()
  await expect(page.getByText('1 von 1 genommen')).toBeVisible()

  // micronutrients: of the six logged entries only the two bananas have data, and the card says so
  const micro = page.getByRole('heading', { name: 'Mikronährstoffe' }).locator('..').locator('..')
  await expect(micro.getByText(/Aus 2 von 6 Einträgen/)).toBeVisible()
  await micro.getByRole('button', { name: 'Anzeigen' }).click()
  await expect(page.getByText('Kalium', { exact: true })).toBeVisible()
  // iodine is in no source we use: it must say so instead of showing a zero
  await expect(page.getByText('keine Daten').first()).toBeVisible()
  await expect(page.getByText(/Blutuntersuchung/)).toBeVisible()
})

test('every main route renders without console errors', async ({ page }) => {
  const errors: string[] = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
  await onboard(page)
  for (const hash of ['#/plan', '#/ernaehrung', '#/fortschritt', '#/mehr', '#/mobility', '#/cardio', '#/einstellungen', '#/modus', '#/wissen', '#/erfolge', '#/freunde']) {
    await page.goto('/' + hash)
    await expect(page.locator('h1')).toBeVisible()
  }
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth)
  expect(overflow).toBe(false)
  // no button may stick out of its card or sheet (long labels must wrap)
  await page.goto('/#/einstellungen')
  const wide = await page.evaluate(() =>
    [...document.querySelectorAll('.btn')].filter((b) => b.getBoundingClientRect().right > window.innerWidth + 1).map((b) => b.textContent),
  )
  expect(wide).toEqual([])
  expect(errors).toEqual([])
})

test('account: register, data syncs to a second device, logout clears it', async ({ browser }) => {
  test.setTimeout(Math.max(60_000, test.info().project.timeout))
  const email = `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`
  const password = 'ein-langes-test-passwort'

  // browser.newPage() would skip the project settings (device, reduced motion) and the per-context set-up
  const device = async () => {
    const ctx = await browser.newContext(test.info().project.use)
    await ownAddress(ctx)
    return ctx.newPage()
  }
  const phone = await device()
  await signUp(phone, email, password)
  await onboard(phone, false)
  // signing up goes through the confirmation link now, so the reminder banner must be gone
  await expect(phone.getByText('Bitte bestätige deine E-Mail-Adresse')).toHaveCount(0)

  // log something and wait for the upload
  await phone.getByRole('link', { name: 'Mehr' }).click()
  await phone.getByRole('link', { name: /Cardio/ }).click()
  await phone.getByRole('button', { name: 'Eintragen' }).click()
  await phone.goto('/#/konto')
  await expect(phone.getByText('Synchronisiert', { exact: true })).toBeVisible({ timeout: 10_000 })

  // a second device signs in and gets the same plan and the cardio entry
  const laptop = await device()
  await laptop.goto('/')
  await laptop.getByLabel('E-Mail').fill(email)
  await laptop.getByLabel('Passwort').fill(password)
  await laptop.locator('form').getByRole('button', { name: 'Anmelden' }).click()
  await expect(laptop.getByRole('heading', { name: /Testi/ })).toBeVisible()
  await laptop.goto('/#/cardio')
  await expect(laptop.getByText('Spazieren / Gehen').last()).toBeVisible()

  // logging out with "remove data" brings back the sign-in screen and an empty device
  await laptop.goto('/#/konto')
  // a long e-mail address must not widen the page
  expect(await laptop.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true)
  await laptop.getByRole('button', { name: 'Abmelden' }).click()
  await laptop.getByRole('button', { name: 'Abmelden und Daten vom Gerät entfernen' }).click()
  await expect(laptop.getByRole('heading', { name: 'Willkommen zurück' })).toBeVisible()
  const stored = await laptop.evaluate(() => JSON.parse(localStorage.getItem('zyklus-v1') ?? '{}').state?.profile ?? null)
  expect(stored).toBeNull()

  // forgot password confirms the request and points to the spam folder
  await laptop.getByRole('button', { name: 'Passwort vergessen?' }).click()
  await laptop.getByRole('dialog').getByLabel('E-Mail').fill(email)
  await laptop.getByRole('button', { name: 'Link senden' }).click()
  await expect(laptop.getByText(/eine Stunde gültig/)).toBeVisible()
  await expect(laptop.getByRole('dialog').getByText(/Schau im Spam-Ordner/)).toBeVisible()
})

test('settings: data from before an account switch can be restored or discarded', async ({ page }) => {
  await onboard(page)
  // what the sync engine stashes when the device starts clean; `foreign` = another account's data
  const stash = (foreign: boolean) =>
    page.evaluate((foreign) => {
      const { syncMeta: _, owner, rev: __, ...state } = JSON.parse(localStorage.getItem('zyklus-v1')!).state
      const from = foreign ? { ...owner, createdAt: owner.createdAt - 1 } : owner
      const entry = { savedAt: Date.UTC(2026, 10, 20, 12), owner: from, doc: { v: 2, state: { ...state, kcalAdjustment: 123 }, stamps: { 's:kcalAdjustment': Date.now() }, tombstones: {} } }
      localStorage.setItem('zyklus-stash', JSON.stringify({ entries: [entry] }))
    }, foreign)
  const restore = page.getByRole('button', { name: 'Vorherige Gerätedaten vom 20. November 2026 wiederherstellen' })
  await stash(false)
  await page.goto('/#/einstellungen')
  await restore.click()
  await expect(page.getByRole('status').filter({ hasText: 'Vorherige Gerätedaten übernommen' })).toBeVisible()
  await expect(restore).toHaveCount(0)
  expect(await page.evaluate(() => [localStorage.getItem('zyklus-stash'), JSON.parse(localStorage.getItem('zyklus-v1')!).state.kcalAdjustment])).toEqual([null, 123])

  // another account's data: no restore, only discard
  await stash(true)
  await page.goto('/#/')
  await page.goto('/#/einstellungen')
  await expect(page.getByText('Vom 20. November 2026 liegen noch Gerätedaten eines anderen Kontos auf diesem Gerät.')).toBeVisible()
  await expect(restore).toHaveCount(0)
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Verwerfen' }).click()
  await expect(page.getByRole('button', { name: 'Verwerfen' })).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('zyklus-stash'))).toBeNull()
})

test('test ids: sign-up, onboarding, a food entry and a workout through the shared vocabulary', async ({ page }) => {
  test.setTimeout(Math.max(60_000, test.info().project.timeout))
  const id = (x: string) => page.getByTestId(x)
  const email = `e2e-ids-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`
  await page.goto('/')
  await id('auth.mode.register').click()
  await id('auth.email').fill(email)
  await id('auth.password').fill('ein-langes-test-passwort')
  await id('auth.consent').check()
  await id('auth.submit').click()
  await expect(id('auth.check.back')).toBeVisible()
  await page.goto(await confirmationLink(page, email))
  await id('auth.verify.continue').click()

  await expect(id('onboarding.step.start')).toBeVisible()
  await id('onboarding.name').fill('Testi')
  await id('onboarding.next').click()
  await id('onboarding.goal.muskelaufbau').click()
  for (let i = 0; i < 7; i++) await id('onboarding.next').click()
  await expect(id('onboarding.step.fertig')).toBeVisible()
  await id('onboarding.finish').click()

  await id('tab.nutrition').click()
  await id('nutrition.meal.mittag.add').click()
  await expect(id('nutrition.add')).toBeVisible()
  await id('nutrition.add.mode.text').click()
  await id('nutrition.add.text').fill('200g Reis')
  await id('nutrition.add.text.confirm').click()
  await expect(id('nutrition.entry')).toHaveCount(1)

  await id('tab.today').click()
  await id('today.start').click()
  await id('checkin.start').click()
  const work = page.locator('[data-testid="workout.set"]:not([data-set-kind="aufwaermen"])').first()
  await work.getByTestId('workout.set.weight').fill('40')
  await work.getByTestId('workout.set.reps').fill('10')
  await work.getByTestId('workout.set.done').click()
  await expect(id('workout.timer')).toBeVisible()
  await id('workout.timer.skip').click()
  await id('workout.finish').click()
  await expect(id('workout.finish.sheet')).toBeVisible()
  await id('workout.finish.rating.4').click()
  await id('workout.finish.save').click()
  await expect(id('today.start')).toBeVisible()
})

test('pages load on demand and still open offline', async ({ page, context }) => {
  await onboard(page)
  // the service worker controls the page and the idle prefetch has cached the lazy page chunks
  await page.waitForFunction(async () => {
    if (!navigator.serviceWorker.controller) return false
    // whatever the cache is called in this version of sw.js
    const keys = (await Promise.all((await caches.keys()).map(async (n) => (await caches.open(n)).keys()))).flat()
    return ['Nutrition', 'Progress', 'More'].every((n) => keys.some((r) => r.url.includes(`/assets/${n}-`)))
  })
  await context.setOffline(true)
  await page.getByRole('link', { name: 'Ernährung' }).click()
  await expect(page.locator('h1')).toBeVisible()
  await page.getByRole('link', { name: 'Fortschritt' }).click()
  await expect(page.getByRole('heading', { name: 'Deine Entwicklung' })).toBeVisible()
  await context.setOffline(false)
})

test('meal planner: create a week, recipe, swap, log, shopping list, vegan', async ({ page }) => {
  await onboard(page)
  await page.getByRole('link', { name: 'Ernährung' }).click()
  await page.getByRole('radio', { name: 'Planer', exact: true }).click()
  await page.getByRole('button', { name: 'Plan erstellen' }).click()
  await expect(page.getByRole('status').filter({ hasText: 'Plan erstellt' })).toBeVisible()

  // every main meal of today is planned
  for (const meal of ['Frühstück', 'Mittagessen', 'Abendessen']) await expect(page.locator('[data-slot="card"] .eyebrow', { hasText: meal })).toBeVisible()
  const first = page.locator('[data-slot="card"]').filter({ has: page.locator('.eyebrow', { hasText: 'Frühstück' }) })
  const dish = (await first.locator('h3').innerText()).trim()

  await first.getByRole('button', { name: `Rezept für ${dish}` }).click()
  await expect(page.getByRole('dialog', { name: dish }).getByRole('heading', { name: 'Zubereitung' })).toBeVisible()
  await page.getByRole('button', { name: 'Schließen' }).click()

  await first.getByRole('button', { name: `${dish} tauschen` }).click()
  await page.getByRole('dialog', { name: 'Gericht tauschen' }).locator('.list-row').first().click()
  await expect(page.getByRole('status').filter({ hasText: 'Getauscht' })).toBeVisible()
  const swapped = (await first.locator('h3').innerText()).trim()
  expect(swapped).not.toBe(dish)

  // logging puts the ingredients into today's diary
  await first.getByRole('button', { name: `${swapped} ins Tagebuch eintragen` }).click()
  await expect(first.getByText('Eingetragen', { exact: true })).toBeVisible()
  await page.getByRole('radio', { name: 'Tagebuch', exact: true }).click()
  // logging a dish opens its meal, so the entries are in sight without a tap
  await expect(page.getByTestId('nutrition.entry').first()).toBeVisible()
  await expect(page.locator('[data-slot="card"] .list-row').first()).toBeVisible()
  await page.getByRole('radio', { name: 'Planer', exact: true }).click()

  await page.getByRole('button', { name: 'Einkaufsliste' }).click()
  const list = page.getByRole('dialog', { name: 'Einkaufsliste' })
  await expect(list.getByRole('heading', { name: 'Vorrat' })).toBeVisible()
  const box = list.getByRole('checkbox').first()
  await box.check()
  await expect(box).toBeChecked()
  await page.getByRole('button', { name: 'Schließen' }).click()

  await page.getByRole('button', { name: 'Vorlieben' }).first().click()
  await page.getByRole('dialog').getByRole('button', { name: 'Vegan' }).click()
  await page.getByRole('dialog').getByRole('button', { name: 'Speichern' }).click()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Neu vorschlagen' }).click()
  await expect(page.locator('[data-slot="badge"]', { hasText: 'Vegan' })).toBeVisible()
  // the suggestions card offers dishes for what is still open today
  await expect(page.getByRole('heading', { name: 'Was passt heute noch?' })).toBeVisible()
})
