import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { ANIMATION } from '../animations'

describe('exercise icons', () => {
  const files = new Set(readdirSync('public/icons/exercise').filter((f) => f.endsWith('.svg')).map((f) => f.replace(/\.svg$/, '')))
  it('every animation pattern has an icon file', () => {
    const missing = [...new Set(Object.values(ANIMATION))].filter((p) => !files.has(p))
    expect(missing).toEqual([])
  })
  it('index.json lists the files that exist', () => {
    const idx = JSON.parse(readFileSync('public/icons/exercise/index.json', 'utf8')) as string[]
    expect([...idx].sort()).toEqual([...files].sort())
  })
  it('home icons exist and draw with currentColor', () => {
    for (const n of ['weight', 'mobility', 'cardio', 'move', 'history']) expect(readFileSync(`public/icons/home/${n}.svg`, 'utf8')).toContain('currentColor')
  })
  it('every icon is a 24 x 24 stroke icon in currentColor (so the theme colours it)', () => {
    for (const f of files) {
      const svg = readFileSync(`public/icons/exercise/${f}.svg`, 'utf8')
      expect(svg, f).toContain('viewBox="0 0 24 24"')
      expect(svg, f).toContain('currentColor')
    }
  })
})
