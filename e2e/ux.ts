import { appendFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { API_PORT } from './env.ts'

/**
 * UX measurements for the audit in docs/ux-audit. Nothing here fails a test: every finding is
 * appended to a raw file (see global-teardown.ts, which folds them into docs/ux-audit/findings.json)
 * and every audited screen gets a full-page screenshot in docs/ux-audit/shots/.
 *
 * What is measured, per route and per sheet/dialog:
 *  - consoleError        console errors and uncaught exceptions while the screen was shown
 *  - overflowX           the page (or the sheet) scrolls sideways, plus the elements that stick out
 *  - smallTarget         interactive elements below 44 x 44 CSS px (WCAG 2.5.5 / Apple HIG)
 *  - hiddenBehindBar     content or controls under the fixed tab bar / timer bar / sticky header
 *  - textOverflow        text wider/taller than its box (scrollWidth > clientWidth)
 *  - escapeDoesNotClose  a sheet that stays open on Escape
 *  - focusNotInDialog    focus did not move into the dialog that opened
 */

export type FindingType = 'consoleError' | 'overflowX' | 'smallTarget' | 'hiddenBehindBar' | 'textOverflow' | 'escapeDoesNotClose' | 'focusNotInDialog'

export interface RawFinding {
  source: string
  project: string
  where: string
  type: FindingType
  /** element without its text: tag, role, first classes */
  struct: string
  /** the visible text or aria-label of the element, language dependent */
  label: string
  detail: string
  theme: string
  lang: string
  width: number
}

interface Hit {
  type: FindingType
  struct: string
  label: string
  detail: string
}

export const AUDIT_DIR = 'docs/ux-audit'
/** raw findings of this run; a run on its own ports (e2e/env.ts) keeps its own */
export const RAW_DIR = join(AUDIT_DIR, API_PORT === '8787' ? '.raw' : `.raw-${API_PORT}`)
export const SHOTS_DIR = join(AUDIT_DIR, 'shots')

/** The matrix of ux-audit.spec.ts: every language, signed in (all screens) and signed out. */
export const AUDIT_LANGS = ['de', 'en', 'vi'] as const
export const MATRIX_RUNS: string[] = AUDIT_LANGS.flatMap((l) => [`all-screens-${l}`, `signed-out-${l}`])
const DONE_DIR = join(RAW_DIR, 'done')
/**
 * A matrix test reached its end. The teardown publishes findings.json only when every run of the
 * matrix completed, whether or not it found anything; findings alone say nothing about coverage.
 */
export function markComplete(run: string) {
  mkdirSync(DONE_DIR, { recursive: true })
  writeFileSync(join(DONE_DIR, run), '')
}
export const completedRuns = (): string[] => (existsSync(DONE_DIR) ? readdirSync(DONE_DIR) : [])

/** Console errors and page errors since the last call of `drain()`. */
export function watchConsole(page: Page) {
  let errors: string[] = []
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  return {
    drain() {
      const out = errors
      errors = []
      return out
    },
  }
}
export type Console = ReturnType<typeof watchConsole>

interface Options {
  /** who produced the finding: 'journey' (one default configuration) or 'matrix' (all themes, languages, widths) */
  source: string
  project: string
  /** console errors collected by watchConsole(); omit where errors are expected (e.g. a deliberate 404) */
  console?: Console
  /** leave the sheet open: skips the Escape check */
  keepOpen?: boolean
  /** called after Escape closed the sheet, to open it again for the next step */
  reopen?: () => Promise<void>
  /** take the full-page screenshot (default true) */
  shot?: boolean
}

/** What the page is showing right now: theme, language, width. */
async function state(page: Page) {
  return page.evaluate(() => {
    const forced = document.documentElement.getAttribute('data-theme')
    const dark = forced ? forced === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches
    return { theme: dark ? 'dark' : 'light', lang: document.documentElement.lang || 'de', width: window.innerWidth }
  })
}

const slug = (s: string) => s.replace(/^#?\/*/, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'heute'

function record(opts: Options, where: string, st: Awaited<ReturnType<typeof state>>, hits: Hit[]) {
  if (!hits.length) return
  mkdirSync(RAW_DIR, { recursive: true })
  const lines = hits.map((h): RawFinding => ({ source: opts.source, project: opts.project, where, ...h, ...st }))
  appendFileSync(join(RAW_DIR, `${opts.project}-${process.pid}.jsonl`), lines.map((l) => `${JSON.stringify(l)}\n`).join(''))
}

/**
 * Runs inside the page. `scope` is the dialog to look at, or null for the whole page. Returns hits
 * only; the caller adds route, theme, language and width.
 */
function measure(scope: string) {
  const root: Element = scope === 'dialog' ? ([...document.querySelectorAll('[role="dialog"]')].pop() ?? document.body) : document.body
  const hits: { type: string; struct: string; label: string; detail: string }[] = []
  const vw = window.innerWidth
  const vh = window.innerHeight

  const textOf = (el: Element) => (el.textContent ?? '').trim().replace(/\s+/g, ' ').slice(0, 40)
  const structOf = (el: Element) => {
    const role = el.getAttribute('role')
    const cls = (typeof el.className === 'string' ? el.className : '')
      .split(/\s+/)
      .filter((c) => c && /^[a-z][a-z0-9_-]*$/i.test(c))
      .slice(0, 2)
      .join('.')
    return el.tagName.toLowerCase() + (role ? `[role=${role}]` : '') + (cls ? `.${cls}` : '')
  }
  const labelOf = (el: Element) => el.getAttribute('aria-label') || el.getAttribute('title') || textOf(el) || (el.id ? `#${el.id}` : '')
  const push = (type: string, el: Element, detail: string) => hits.push({ type, struct: structOf(el), label: labelOf(el), detail })

  const visible = (el: Element) => {
    const cs = getComputedStyle(el)
    if (cs.display === 'none' || cs.visibility === 'hidden') return false
    const r = el.getBoundingClientRect()
    if (r.width === 0 || r.height === 0) return false
    // visually hidden text for screen readers
    if (r.width <= 1 || r.height <= 1) return false
    return true
  }
  /** an ancestor clips or scrolls sideways, so a wide child is intended */
  const clippedByAncestor = (el: Element) => {
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      const ox = getComputedStyle(p).overflowX
      if (ox !== 'visible') return true
    }
    return false
  }

  // ---- sideways overflow
  const scroller = scope === 'dialog' && root !== document.body ? (root.querySelector('.overflow-y-auto') ?? root) : document.documentElement
  if (scroller.scrollWidth > (scope === 'dialog' ? scroller.clientWidth : vw) + 0) {
    hits.push({ type: 'overflowX', struct: scope === 'dialog' ? 'dialog' : 'page', label: '', detail: `scrollWidth ${scroller.scrollWidth} > ${scope === 'dialog' ? scroller.clientWidth : vw}` })
  }
  let sticking = 0
  for (const el of root.querySelectorAll('*')) {
    if (sticking >= 8) break
    if (!visible(el) || el.closest('svg') || clippedByAncestor(el)) continue
    const r = el.getBoundingClientRect()
    if (r.right > vw + 1 || r.left < -1) {
      sticking++
      push('overflowX', el, `sticks out of the viewport: left ${Math.round(r.left)}, right ${Math.round(r.right)}, viewport ${vw}`)
    }
  }

  // ---- touch targets
  const INTERACTIVE = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=switch], [role=radio], [role=checkbox], [role=tab], [role=link], [tabindex]:not([tabindex="-1"])'
  const interactive = [...root.querySelectorAll(INTERACTIVE)].filter(visible)
  for (const el of interactive) {
    // a native checkbox inside a label is operated through the label
    const box = (el instanceof HTMLInputElement && (el.type === 'checkbox' || el.type === 'radio') && el.closest('label')) || el
    // a link inside a sentence is exempt (WCAG 2.5.8): inline, and its parent has other text around it
    if (el.tagName === 'A' && getComputedStyle(el).display === 'inline' && (el.parentElement?.textContent ?? '').trim() !== (el.textContent ?? '').trim()) continue
    // layout size: the box without a transform (a pressed control is scaled to 97 % for a moment)
    const size = box instanceof HTMLElement ? { w: box.offsetWidth, h: box.offsetHeight } : { w: box.getBoundingClientRect().width, h: box.getBoundingClientRect().height }
    if (size.w < 43.5 || size.h < 43.5) push('smallTarget', el, `${Math.round(size.w)}x${Math.round(size.h)}`)
  }

  // ---- text that does not fit its box
  const seen = new Set<string>()
  for (const el of root.querySelectorAll('*')) {
    if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.closest('svg')) continue
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && (n.textContent ?? '').trim().length > 0)
    if (!own || !visible(el)) continue
    const cs = getComputedStyle(el)
    if (cs.display === 'inline') continue
    const wide = el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'auto' && cs.overflowX !== 'scroll'
    const tall = (cs.overflowY === 'hidden' || cs.overflowY === 'clip') && el.scrollHeight > el.clientHeight + 1
    if (!wide && !tall) continue
    const key = `${structOf(el)}|${labelOf(el)}`
    if (seen.has(key)) continue
    seen.add(key)
    push('textOverflow', el, wide ? `scrollWidth ${el.scrollWidth} > clientWidth ${el.clientWidth}${cs.textOverflow === 'ellipsis' ? ' (ellipsis)' : ''}` : `scrollHeight ${el.scrollHeight} > clientHeight ${el.clientHeight}, clipped`)
  }

  // ---- behind fixed bars (page only: a sheet covers the bars)
  if (scope === 'page') {
    const bars = [...document.querySelectorAll('*')].filter((el) => {
      const cs = getComputedStyle(el)
      if ((cs.position !== 'fixed' && cs.position !== 'sticky') || !visible(el)) return false
      const r = el.getBoundingClientRect()
      return r.height < 220 && (r.bottom >= vh - 1 || r.top <= 1) && r.width > vw / 2
    })
    // what is covered by a bar that the page can still be scrolled clear of is not hidden, so the check
    // runs at the end of the scroll (bottom bars) and at the start (bars at the top)
    const checkAt = (where: string, among: Element[]) => {
      const isBar = (el: Element | null) => !!el && among.some((b) => b.contains(el))
      for (const el of interactive) {
        const r = el.getBoundingClientRect()
        const x = Math.min(Math.max(r.left + r.width / 2, 0), vw - 1)
        const y = Math.min(Math.max(r.top + r.height / 2, 0), vh - 1)
        if (r.bottom < 0 || r.top > vh) continue
        const top = document.elementFromPoint(x, y)
        if (top && !el.contains(top) && !top.contains(el) && isBar(top)) {
          let by = top
          while (by.parentElement && among.some((b) => b.contains(by.parentElement!)) && by.parentElement !== document.body) by = by.parentElement
          push('hiddenBehindBar', el, `${where}: covered by ${structOf(by)}`)
        }
      }
    }
    const maxScroll = document.documentElement.scrollHeight - vh
    window.scrollTo(0, maxScroll)
    const bottomBars = bars.filter((b) => b.getBoundingClientRect().bottom >= vh - 1)
    checkAt('at the bottom of the page', bottomBars)
    // the last piece of content must be able to scroll clear of the bottom bar
    if (bottomBars.length && maxScroll > 0) {
      const barTop = Math.min(...bottomBars.map((b) => b.getBoundingClientRect().top))
      let lowest: Element | null = null
      let lowestY = 0
      for (const el of document.querySelectorAll('main *')) {
        if (!visible(el) || bars.some((b) => b.contains(el))) continue
        const own = [...el.childNodes].some((n) => (n.nodeType === 3 && (n.textContent ?? '').trim()) || false) || el.matches(INTERACTIVE)
        if (!own) continue
        const b = el.getBoundingClientRect().bottom
        if (b > lowestY) {
          lowestY = b
          lowest = el
        }
      }
      if (lowest && lowestY > barTop + 1) push('hiddenBehindBar', lowest, `last content ends ${Math.round(lowestY - barTop)}px below the top of the bottom bar`)
    }
    window.scrollTo(0, 0)
    checkAt('at the top of the page', bars.filter((b) => b.getBoundingClientRect().top <= 1))
  }
  return hits
}

/** Measure the screen that is showing, write findings and a screenshot. */
export async function audit(page: Page, where: string, opts: Options) {
  const st = await state(page)
  await page.waitForTimeout(150) // layout settles after a route change
  const hits = (await page.evaluate(measure, 'page')) as Hit[]
  for (const e of opts.console?.drain() ?? []) hits.push({ type: 'consoleError', struct: 'console', label: '', detail: e.slice(0, 200) })
  record(opts, where, st, dedupe(hits))
  if (opts.shot !== false) await screenshot(page, where, st)
}

/**
 * Measure the dialog that is open: the same checks as a page, plus focus and Escape. Unless
 * `keepOpen` is set the sheet is closed with Escape (that is the test); `reopen` opens it again.
 */
export async function auditSheet(page: Page, name: string, opts: Options) {
  const where = `sheet-${slug(name)}`
  const st = await state(page)
  const dialog = page.locator('[role="dialog"]').last()
  await dialog.waitFor({ state: 'visible' })
  await page.waitForTimeout(350) // the sheet slides in; measure it where it ends up
  const hits = (await page.evaluate(measure, 'dialog')) as Hit[]
  for (const e of opts.console?.drain() ?? []) hits.push({ type: 'consoleError', struct: 'console', label: '', detail: e.slice(0, 200) })

  const focus = await page.evaluate(() => {
    const d = [...document.querySelectorAll('[role="dialog"]')].pop()
    const a = document.activeElement
    return { inside: !!d && !!a && d.contains(a), active: a ? `${a.tagName.toLowerCase()}${a.getAttribute('aria-label') ? ` "${a.getAttribute('aria-label')}"` : ''}` : 'none' }
  })
  if (!focus.inside) hits.push({ type: 'focusNotInDialog', struct: 'dialog', label: '', detail: `focus stayed on ${focus.active}` })

  if (opts.shot !== false) await screenshot(page, where, st)

  if (!opts.keepOpen) {
    await page.keyboard.press('Escape')
    const closed = await dialog.waitFor({ state: 'hidden', timeout: 1500 }).then(
      () => true,
      () => false,
    )
    if (!closed) hits.push({ type: 'escapeDoesNotClose', struct: 'dialog', label: '', detail: 'the sheet is still open after Escape' })
    else await opts.reopen?.()
  }
  record(opts, where, st, dedupe(hits))
}

function dedupe(hits: Hit[]): Hit[] {
  const seen = new Set<string>()
  return hits.filter((h) => {
    const k = `${h.type}|${h.struct}|${h.label}|${h.detail}`
    if (seen.has(k)) return false
    seen.add(k)
    return true
  })
}

async function screenshot(page: Page, where: string, st: { theme: string; lang: string; width: number }) {
  mkdirSync(SHOTS_DIR, { recursive: true })
  await page.screenshot({ path: join(SHOTS_DIR, `${slug(where)}-${st.theme}-${st.lang}-${st.width}.png`), fullPage: true, scale: 'css' }).catch(() => undefined)
}
