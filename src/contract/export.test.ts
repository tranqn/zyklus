/**
 * Writes the shared contract for the native apps: `EXPORT_CONTRACT=<dir> pnpm contract` (default
 * `contract/` at the repository root, which git ignores). Skipped in normal test runs; the round
 * trip of the same files runs in every `pnpm verify` (roundtrip.test.ts).
 */
import { execSync } from 'node:child_process'
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  process.env.TZ = 'Europe/Berlin'
})

import { buildContract, buildContractBinaries } from './build'
import { checkExportDestination } from './destination'
import { installDeterminism } from './harness'

function source(): string {
  try {
    return execSync('git describe --always --dirty --abbrev=40', { encoding: 'utf8' }).trim()
  } catch {
    return 'unknown'
  }
}

describe.runIf(process.env.EXPORT_CONTRACT)('contract export', () => {
  it('writes the contract', async () => {
    installDeterminism()
    const dir = resolve(process.env.EXPORT_CONTRACT!)
    // everything is built and checked before the destination is touched, and only an earlier
    // export (or nothing) is ever deleted there
    checkExportDestination(dir)
    const files = await buildContract({ source: source() })
    const binaries = buildContractBinaries()
    rmSync(dir, { recursive: true, force: true })
    for (const [path, text] of files) {
      const target = join(dir, path)
      mkdirSync(dirname(target), { recursive: true })
      writeFileSync(target, text)
    }
    expect(files.size).toBeGreaterThan(0)
    // binary part: copied, then compared byte for byte with the source
    for (const [path, source] of binaries) {
      const target = join(dir, path)
      mkdirSync(dirname(target), { recursive: true })
      copyFileSync(source, target)
      expect(readFileSync(target).equals(readFileSync(source)), path).toBe(true)
    }
    expect(readdirSync(join(dir, 'anim3d')).sort()).toEqual([...binaries.keys()].map((p) => p.slice('anim3d/'.length)).sort())
  }, 300_000)
})
