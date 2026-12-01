import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { checkExportDestination } from './destination'

const dirs: string[] = []
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'zyklus-contract-'))
  dirs.push(d)
  return d
}
const earlierExport = (d: string) => {
  writeFileSync(join(d, 'VERSION'), '1.3.0\n')
  writeFileSync(join(d, 'SOURCE'), 'abc\n')
  writeFileSync(join(d, 'README.md'), '# Zyklus contract 1.3.0\n')
}
afterEach(() => dirs.splice(0).forEach((d) => rmSync(d, { recursive: true, force: true })))

describe('contract export destination', () => {
  it('accepts a missing or empty directory and an earlier export', () => {
    const d = tmp()
    expect(() => checkExportDestination(join(d, 'new'))).not.toThrow()
    expect(() => checkExportDestination(d)).not.toThrow()
    earlierExport(d)
    mkdirSync(join(d, 'anim3d'))
    expect(() => checkExportDestination(d)).not.toThrow()
  })

  it('refuses a directory with other files, such as a project or the repository root', () => {
    const d = tmp()
    writeFileSync(join(d, 'package.json'), '{}')
    expect(() => checkExportDestination(d)).toThrow(/refusing/)
    expect(() => checkExportDestination(process.cwd())).toThrow(/refusing/)
    const repo = tmp()
    earlierExport(repo)
    mkdirSync(join(repo, '.git'))
    expect(() => checkExportDestination(repo)).toThrow(/refusing/)
  })

  it('refuses a file', () => {
    const f = join(tmp(), 'file')
    writeFileSync(f, '')
    expect(() => checkExportDestination(f)).toThrow(/not a directory/)
  })
})
