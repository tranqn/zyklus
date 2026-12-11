import { existsSync } from 'node:fs'
import { defineConfig, devices } from '@playwright/test'
// ports are configurable so two suites can run side by side; each run on its own ports also gets
// its own database, mailbox and build (e2e/env.ts). The defaults are unchanged.
import { API_PORT, DATA_DIR, OUT_DIR, WEB_PORT } from './e2e/env.ts'

/**
 * The auth rate limits, raised for this run only (server/src/config.ts): a parallel suite signs in,
 * resends and resets far more often from one machine than a person does. Production keeps the
 * built-in values; the tests that are about the limits run against the API in server/src/app.test.ts.
 */
const LIMITS = { REGISTER_LIMIT_PER_HOUR: '1000', LOGIN_IP_LIMIT: '1000', FORGOT_IP_LIMIT: '1000', RESEND_LIMIT: '1000', PASSWORD_LIMIT: '1000' }

/*
 * GitHub's Linux runners have no GPU: WebKitGTK paints every pixel in software, and at the iPhone's 3x (2x on the SE)
 * a frame takes seconds, so clicks never see a stable element (CI runs 46689666871, 46757283634; see
 * docs/review-2026-12-web.md). There the WebKit projects keep their viewport, touch and user agent but draw at 1x.
 * On macOS (and in real Safari) nothing changes.
 */
const linuxWebKit = process.platform === 'linux' ? { deviceScaleFactor: 1 } : {}
/** Even at 1x a WebKitGTK frame stays slow there; the longest flows (two devices) need more than the default time. */
const linuxWebKitTimeout = process.platform === 'linux' ? { timeout: 120_000 } : {}

/*
 * Google Chrome itself (channel 'chrome'), the browser users have: it plays H.264 everywhere, Playwright's Chromium
 * only where the system decodes it (macOS yes; a build without proprietary codecs, presumably the Linux CI, no). e2e/real-chrome.spec.ts asserts there that the 3D clips
 * really play instead of the 2D fallback (the HEVC <source> bug, fix/kugel-3d). It runs where Chrome is installed and
 * never in CI, whose job installs only Playwright's chromium and webkit.
 */
const CHROME_PATHS = ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/opt/google/chrome/chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']
const realChrome = !process.env.CI && CHROME_PATHS.some((p) => existsSync(p))

export default defineConfig({
  testDir: 'e2e',
  // UX findings of the run are folded into docs/ux-audit/findings.json (see e2e/ux.ts)
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  // generous: a shared CI runner (or a developer machine rendering Blender clips) can be several times slower
  timeout: 45_000,
  expect: { timeout: 10_000 },
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    locale: 'de-DE',
    trace: 'retain-on-failure',
    // Playwright waits for an element to stop moving before it clicks, and every control now
    // springs on press. The app turns all animation off under reduce (src/index.css), so this
    // keeps the tests deterministic instead of racing the spring.
    reducedMotion: 'reduce',
  },
  // mobile first: the app is built for phones
  projects: [
    // (ux-audit.spec.ts walks every screen in light/dark, de/en/vi and two widths itself: it runs here only)
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testIgnore: /vi\.spec|real-chrome/ },
    // smallest common phone width: catches labels and layouts that overflow
    { name: 'small', use: { ...devices['iPhone SE'], browserName: 'chromium', viewport: { width: 320, height: 568 } }, grep: /every main route|account/, testIgnore: /vi\.spec|ux-audit/ },
    // Vietnamese users get the full app in Vietnamese (browser language vi-VN)
    { name: 'vi', use: { ...devices['Pixel 7'], locale: 'vi-VN' }, testMatch: /vi\.spec/ },
    // Safari engine: the iPhone is where the PWA is most likely to break (viewport units, safe areas, media)
    { name: 'webkit-iphone', use: { ...devices['iPhone 15'], ...linuxWebKit }, ...linuxWebKitTimeout, testMatch: /journey|smoke/ },
    { name: 'webkit-se', use: { ...devices['iPhone SE'], ...linuxWebKit }, ...linuxWebKitTimeout, testMatch: /journey/ },
    { name: 'vi-small', use: { ...devices['iPhone SE'], browserName: 'chromium', locale: 'vi-VN', viewport: { width: 320, height: 568 } }, testMatch: /vi\.spec/, grep: /overflow/ },
    // real codecs: the 3D clips in Google Chrome (see CHROME_PATHS above); skipped in CI and without Chrome
    ...(realChrome ? [{ name: 'chrome', use: { ...devices['Desktop Chrome'], channel: 'chrome' }, testMatch: /real-chrome/ }] : []),
  ],
  webServer: [
    {
      // fresh database per run; mails are printed to the log instead of sent
      command: `rm -rf ${DATA_DIR} && node server/src/index.ts`,
      env: { PORT: API_PORT, APP_ORIGIN: `http://localhost:${WEB_PORT}`, DATA_DIR, ...LIMITS },
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
    {
      command: `pnpm build --outDir ${OUT_DIR} && pnpm preview --outDir ${OUT_DIR} --port ${WEB_PORT} --strictPort`,
      env: { API_PROXY_PORT: API_PORT },
      url: `http://localhost:${WEB_PORT}`,
      reuseExistingServer: !process.env.CI,
      timeout: 120_000,
    },
  ],
})
