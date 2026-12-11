import { expect, test, type Locator, type Page } from '@playwright/test'
import { openAllPlanDays, signUp } from './helpers.ts'

/**
 * The 3D clips in Google Chrome (project `chrome`, playwright.config.ts), the browser the bug was seen in. Chrome cannot
 * play the `<source type='video/mp4; codecs="hvc1"'>` and fires `error` at it before it moves on to the H.264 source;
 * React passed that event on to the <video>'s onError, so every clip counted as failed and the 2D animation took its
 * place (the crystal ball on "Heute", the exercise info, mobility; cardio kept only its poster). Only Safari, which
 * plays HEVC, showed clips. The suite took the fallback in Chromium for a missing H.264 decoder (see playsClips in
 * helpers.ts); in CI, whose Chromium may really lack it, the other projects cannot catch this, so it is pinned here.
 */
test.use({ reducedMotion: 'no-preference' })

/** A new account with the goal the bug was seen with, landed on "Heute". */
async function onboardRecomposition(page: Page) {
  await signUp(page)
  await page.getByLabel('Wie dürfen wir dich nennen? (optional)').fill('Testi')
  await page.getByRole('button', { name: 'Plan erstellen' }).click()
  await page.getByRole('button', { name: /Body Recomposition/ }).click()
  for (let i = 0; i < 7; i++) await page.getByRole('button', { name: 'Weiter' }).click()
  await page.getByRole('button', { name: "Los geht's" }).click()
  await expect(page.getByRole('heading', { name: /Testi/ }).first()).toBeVisible()
}

/** The <video> in `scope` has loaded its clip (a decoded frame) and no 2D animation stands in for it. */
async function expectClip(scope: Locator) {
  const video = scope.locator('video')
  await expect(video).toHaveCount(1)
  await expect.poll(() => video.evaluate((v) => (v as HTMLVideoElement).readyState), { timeout: 10_000 }).toBeGreaterThanOrEqual(2)
  expect(await video.evaluate((v) => (v as HTMLVideoElement).currentSrc)).toMatch(/\/anim3d\/.+\.mp4\?v=/)
  // the 2D animation is drawn as SVG (the ball has no icons of its own; a dialog's play button and close icon are SVG too)
  await expect(scope.locator('[data-state] svg, [role="img"] svg')).toHaveCount(0)
  return video
}

const time = (video: Locator) => video.evaluate((v) => (v as HTMLVideoElement).currentTime)
const paused = (video: Locator) => video.evaluate((v) => (v as HTMLVideoElement).paused)

test('the crystal ball loops the 3D clip, not the 2D animation, and a tap pauses and plays it', async ({ page }) => {
  test.setTimeout(90_000)
  await onboardRecomposition(page)
  const ball = page.getByTestId('today.ball')
  const video = await expectClip(ball)
  await expect.poll(() => paused(video)).toBe(false)
  await expect(ball).toHaveAttribute('aria-pressed', 'false')
  await expect(ball).toHaveAttribute('aria-label', /^Animation anhalten: \S/)
  // it keeps looping past the old 5 seconds: the clip itself is shorter, so it is the loop that keeps time moving
  await page.waitForTimeout(6_000)
  const t1 = await time(video)
  await expect.poll(() => time(video)).not.toBe(t1)
  expect(await paused(video)).toBe(false)
  await expect(ball.locator('svg')).toHaveCount(0)

  await ball.click()
  await expect(ball).toHaveAttribute('aria-pressed', 'true')
  await expect(ball).toHaveAttribute('aria-label', /^Animation abspielen: \S/)
  await expect.poll(() => paused(video)).toBe(true)
  // paused, it stays the 3D clip on its frame
  await expect(ball.locator('video')).toHaveCount(1)
  await expect(ball.locator('svg')).toHaveCount(0)
  await ball.click()
  await expect(ball).toHaveAttribute('aria-pressed', 'false')
  await expect.poll(() => paused(video)).toBe(false)
  // the ball starts nothing
  await expect(page.getByTestId('checkin')).toHaveCount(0)
  await expect(page).not.toHaveURL(/#\/training/)
})

test('the exercise info plays the 3D clip of the squat', async ({ page }) => {
  await onboardRecomposition(page)
  await page.getByRole('link', { name: 'Plan' }).click()
  await openAllPlanDays(page)
  await page.getByRole('button', { name: 'Übung hinzufügen' }).first().click()
  await page.getByLabel('Übung suchen').fill('Kniebeuge (Langhantel)')
  await page.getByRole('dialog').locator('.list-row', { hasText: 'Kniebeuge (Langhantel)' }).first().click()
  await page.getByRole('button', { name: 'Infos zu Kniebeuge (Langhantel)' }).click()
  const dialog = page.getByRole('dialog')
  const video = await expectClip(dialog)
  await expect(video).toHaveAttribute('data-state', 'playing')
  await expect.poll(() => paused(video)).toBe(false)
})
