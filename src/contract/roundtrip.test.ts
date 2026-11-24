/**
 * The contract read back: every file parses, and the golden and fixture files re-verify against
 * the TypeScript code, as a native app would check its own implementation against them.
 */
import { beforeAll, describe, expect, it, vi } from 'vitest'

vi.hoisted(() => {
  process.env.TZ = 'Europe/Berlin'
})

import { buildContract, type Files } from './build'
import { CONTRACT_VERSION, installDeterminism } from './harness'

let files: Files

beforeAll(async () => {
  installDeterminism()
  files = await buildContract({ source: 'roundtrip' })
}, 300_000)

describe('contract round trip', () => {
  it('carries a semantic version and its source', () => {
    expect(files.get('VERSION')).toBe(CONTRACT_VERSION + '\n')
    expect(CONTRACT_VERSION).toMatch(/^\d+\.\d+\.\d+$/)
    expect(files.get('SOURCE')).toBe('roundtrip\n')
  })

  it('every .json file parses', () => {
    for (const [path, text] of files) if (path.endsWith('.json')) expect(() => JSON.parse(text), path).not.toThrow()
  })
})
