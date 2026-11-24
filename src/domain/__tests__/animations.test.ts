import { existsSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { CARDIO, MOBILITY } from '../activities'
import { ANIMATION, CARDIO_ANIMATION, MOBILITY_ANIMATION } from '../animations'
import { hasClip } from '../clips'
import { EXERCISES } from '../exercises'

describe('exercise animations', () => {
  it('every built-in exercise has an animation that was exported', () => {
    expect(EXERCISES.filter((e) => !ANIMATION[e.id]).map((e) => e.id)).toEqual([])
    const missing = [...new Set(Object.values(ANIMATION))].filter((p) => !existsSync(new URL(`../../../public/anim/${p}.json`, import.meta.url)))
    expect(missing).toEqual([])
  })

  it('every mobility move has an animation: an exported 2D file or a rendered 3D clip', () => {
    const names = new Set(MOBILITY.flatMap((r) => r.moves.map((m) => m.name.de)))
    expect(Object.keys(MOBILITY_ANIMATION).filter((k) => !names.has(k))).toEqual([])
    expect([...names].filter((n) => !MOBILITY_ANIMATION[n])).toEqual([])
    const missing = [...new Set(Object.values(MOBILITY_ANIMATION))].filter((p) => !hasClip(p) && !existsSync(new URL(`../../../public/anim/${p}.json`, import.meta.url)))
    expect(missing).toEqual([])
  })

  it('every cardio activity has a rendered 3D clip', () => {
    expect(CARDIO.map((a) => CARDIO_ANIMATION[a.id]).filter((p) => !hasClip(p))).toEqual([])
  })
})
