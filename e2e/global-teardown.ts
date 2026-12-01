import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { AUDIT_DIR, completedRuns, MATRIX_RUNS, RAW_DIR, type RawFinding } from './ux.ts'

interface Group {
  type: string
  where: string
  selector: string
  examples: string[]
  detail: string
  details: string[]
  combos: string[]
  sources: string[]
  count: number
}

/**
 * Folds the raw findings of all workers into docs/ux-audit/findings.json: one entry per
 * (type, screen, element), listing the theme-language-width combinations it was seen in.
 * Only a run in which every matrix test of ux-audit.spec.ts completed replaces the file (also when
 * it found nothing), so a single spec, a filtered language or a failed matrix test cannot replace
 * the committed audit with a partial one.
 */
export default function globalTeardown() {
  const done = completedRuns()
  if (!MATRIX_RUNS.every((r) => done.includes(r))) return
  const raw: RawFinding[] = readdirSync(RAW_DIR)
    .filter((f) => f.endsWith('.jsonl'))
    .flatMap((f) =>
      readFileSync(join(RAW_DIR, f), 'utf8')
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l) as RawFinding),
    )

  const groups = new Map<string, Group>()
  for (const r of raw) {
    // console errors and focus/escape findings are about the message, not the element
    const key = [r.type, r.where, r.struct, r.type === 'consoleError' ? r.detail : ''].join('|')
    const g = groups.get(key) ?? { type: r.type, where: r.where, selector: r.struct, examples: [], detail: r.detail, details: [], combos: [], sources: [], count: 0 }
    groups.set(key, g)
    g.count++
    const combo = `${r.theme}-${r.lang}-${r.width}`
    if (!g.combos.includes(combo)) g.combos.push(combo)
    if (!g.sources.includes(r.source)) g.sources.push(r.source)
    if (r.label && !g.examples.includes(r.label) && g.examples.length < 3) g.examples.push(r.label)
    if (r.detail && !g.details.includes(r.detail) && g.details.length < 4) g.details.push(r.detail)
  }
  const findings = [...groups.values()].sort((a, b) => a.type.localeCompare(b.type) || a.where.localeCompare(b.where) || a.selector.localeCompare(b.selector))
  const byType: Record<string, { entries: number; occurrences: number }> = {}
  for (const g of findings) {
    const t = (byType[g.type] ??= { entries: 0, occurrences: 0 })
    t.entries++
    t.occurrences += g.count
  }
  const screens = new Set(raw.map((r) => r.where))
  writeFileSync(
    join(AUDIT_DIR, 'findings.json'),
    `${JSON.stringify({ generatedAt: new Date().toISOString(), note: 'Measured, not asserted. Screenshots: docs/ux-audit/shots (not committed).', summary: { entries: findings.length, occurrences: raw.length, screensWithFindings: screens.size, byType }, findings }, null, 1)}\n`,
  )
}
