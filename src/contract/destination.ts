import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

/**
 * May `pnpm contract` delete `dir` and write a new export there? Only if it does not exist, is
 * empty, or holds an earlier export (VERSION, SOURCE and the README the exporter writes) and is
 * not a repository root. Anything else (a native project, `.`, a typo) is refused before a file
 * is touched.
 */
export function checkExportDestination(dir: string): void {
  if (!existsSync(dir)) return
  if (!statSync(dir).isDirectory()) throw new Error(`EXPORT_CONTRACT=${dir} is not a directory`)
  const entries = readdirSync(dir)
  if (entries.length === 0) return
  const readme = join(dir, 'README.md')
  const earlier =
    !entries.includes('.git') &&
    entries.includes('VERSION') &&
    entries.includes('SOURCE') &&
    existsSync(readme) &&
    readFileSync(readme, 'utf8').startsWith('# Zyklus contract')
  if (!earlier) throw new Error(`EXPORT_CONTRACT=${dir} is not empty and holds no earlier contract export: refusing to replace it`)
}
