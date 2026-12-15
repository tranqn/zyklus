import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { applyPalette, BAR_COLOR, currentPalette, PALETTES, storedPalette, SWATCH } from './palette'

const memoryStorage = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}
const fakeRoot = () => {
  const attrs = new Map<string, string>()
  return {
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => void attrs.set(k, v),
    removeAttribute: (k: string) => void attrs.delete(k),
    attrs,
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('palette (Farbwelt)', () => {
  it('defaults to Aurora, also for unknown or blocked storage', () => {
    vi.stubGlobal('localStorage', memoryStorage())
    expect(storedPalette()).toBe('aurora')
    localStorage.setItem('zyklus-palette', 'neon')
    expect(storedPalette()).toBe('aurora')
    vi.stubGlobal('localStorage', { getItem: () => { throw new Error('blocked') } })
    expect(storedPalette()).toBe('aurora')
  })

  it('stores the choice and sets data-palette; Aurora has no attribute', () => {
    const root = fakeRoot()
    vi.stubGlobal('localStorage', memoryStorage())
    vi.stubGlobal('document', { documentElement: root })
    applyPalette('glut')
    expect(root.attrs.get('data-palette')).toBe('glut')
    expect(storedPalette()).toBe('glut')
    expect(currentPalette()).toBe('glut')
    applyPalette('aurora')
    expect(root.attrs.has('data-palette')).toBe(false)
    expect(storedPalette()).toBe('aurora')
  })

  it('every palette has bar colours, swatches and a light and dark block in palettes.css', () => {
    const css = readFileSync(new URL('../styles/palettes.css', import.meta.url), 'utf8')
    for (const p of PALETTES) {
      expect(BAR_COLOR[p].light).toMatch(/^#[0-9a-f]{6}$/)
      expect(SWATCH[p]).toHaveLength(3)
      if (p === 'aurora') continue
      expect(css).toContain(`:root[data-palette='${p}'][data-theme='light']`)
      expect(css).toContain(`:root[data-palette='${p}'][data-theme='dark']`)
      // the browser bar matches the page background of the palette
      expect(css).toContain(`--bg: ${BAR_COLOR[p].light};`)
      expect(css).toContain(`--bg: ${BAR_COLOR[p].dark};`)
    }
  })
})
