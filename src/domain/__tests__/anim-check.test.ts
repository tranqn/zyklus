import { createHash } from 'node:crypto'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ANIMATION, MOBILITY_ANIMATION } from '../animations'
import { ANIM_VERSION } from '../animVersions'
import { CLIP_VERSION } from '../clipVersions'

type Issue = { kind: string; detail: string; t: number; value: number }
type Result = { name: string; issues: Issue[] }
const tools = '../../../tools/anim/'
const { PATTERNS } = (await import(/* @vite-ignore */ `${tools}patterns.mjs`)) as { PATTERNS: Record<string, unknown> }
const { checkAll } = (await import(/* @vite-ignore */ `${tools}check.mjs`)) as { checkAll: (p: Record<string, unknown>) => Result[] }
const anim = new URL('../../../public/anim/', import.meta.url)

describe('animation poses (tools/anim/check.mjs)', () => {
  it('no pattern sinks into the floor, leaves the canvas, misses a target or bends a joint the wrong way', () => {
    const bad = checkAll(PATTERNS)
      .filter((r) => r.issues.length)
      .map((r) => `${r.name}: ${r.issues.map((i) => `${i.kind} ${i.detail} (${i.value} bei ${i.t} s)`).join(', ')}`)
    expect(bad).toEqual([])
  })

  it('every mapped pattern is defined as a 2D pattern or rendered as a 3D clip', () => {
    const used = new Set([...Object.values(ANIMATION), ...Object.values(MOBILITY_ANIMATION)])
    expect([...used].filter((p) => !(p in PATTERNS) && !(p in CLIP_VERSION))).toEqual([])
  })

  it('the version map matches the exported files (rebuild with node tools/anim/build.mjs)', () => {
    const files = readdirSync(anim).filter((f) => f.endsWith('.json') && f !== 'index.json')
    const actual = Object.fromEntries(files.map((f) => [f.slice(0, -5), createHash('sha1').update(readFileSync(new URL(f, anim))).digest('hex').slice(0, 8)]))
    expect(ANIM_VERSION).toEqual(actual)
  })

  it('every 3D clip exists in both themes with poster and HEVC variant', () => {
    const missing = Object.keys(CLIP_VERSION).flatMap((c) =>
      ['light', 'dark'].flatMap((th) => ['.mp4', '.hevc.mp4', '.jpg'].map((ext) => `${c}-${th}${ext}`)),
    ).filter((f) => !existsSync(new URL(`../../../public/anim3d/${f}`, import.meta.url)))
    expect(missing).toEqual([])
  })
})
