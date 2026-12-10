import { afterEach, describe, expect, it, vi } from 'vitest'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { readOpen, useRememberedOpen, writeOpen } from './useRememberedOpen'

const memoryStorage = () => {
  const m = new Map<string, string>()
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m }
}

afterEach(() => vi.unstubAllGlobals())

describe('useRememberedOpen', () => {
  it('is closed by default and takes the default given', () => {
    vi.stubGlobal('localStorage', memoryStorage())
    expect(readOpen('t.default')).toBe(false)
    expect(readOpen('t.default-open', true)).toBe(true)
  })

  it('remembers the state per key on the device', () => {
    const store = memoryStorage()
    vi.stubGlobal('localStorage', store)
    writeOpen('t.a', true)
    expect(store.m.get('zyklus-open:t.a')).toBe('1')
    expect(readOpen('t.a')).toBe(true)
    expect(readOpen('t.b')).toBe(false)
    writeOpen('t.a', false)
    expect(store.m.get('zyklus-open:t.a')).toBe('0')
    // an explicit "closed" beats a default of open
    expect(readOpen('t.a', true)).toBe(false)
  })

  it('a stored value is what the box renders with after a reload', () => {
    vi.stubGlobal('localStorage', memoryStorage())
    vi.stubGlobal('window', { addEventListener() {}, removeEventListener() {} })
    const Probe = () => createElement('i', null, String(useRememberedOpen('t.reload')[0]))
    expect(renderToString(createElement(Probe))).toContain('false')
    writeOpen('t.reload', true)
    expect(renderToString(createElement(Probe))).toContain('true')
  })

  it('works without localStorage: this session still remembers, nothing throws', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(readOpen('t.none')).toBe(false)
    expect(() => writeOpen('t.none', true)).not.toThrow()
    expect(readOpen('t.none')).toBe(true)
  })

  it('works when the storage throws (private window, blocked cookies)', () => {
    const boom = () => {
      throw new DOMException('denied', 'SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: boom, setItem: boom })
    expect(readOpen('t.throw')).toBe(false)
    expect(() => writeOpen('t.throw', true)).not.toThrow()
    expect(readOpen('t.throw')).toBe(true)
  })

  it('ignores a stored value it does not know', () => {
    const store = memoryStorage()
    store.m.set('zyklus-open:t.junk', 'banana')
    vi.stubGlobal('localStorage', store)
    expect(readOpen('t.junk')).toBe(false)
    expect(readOpen('t.junk', true)).toBe(true)
  })

  it('a write that fails: the session value wins over the old stored one, and the stale value is removed', () => {
    const removed: string[] = []
    vi.stubGlobal('localStorage', {
      getItem: () => '1',
      setItem: () => {
        throw new DOMException('quota', 'QuotaExceededError')
      },
      removeItem: (k: string) => void removed.push(k),
    })
    expect(readOpen('t.stale')).toBe(true)
    writeOpen('t.stale', false)
    expect(readOpen('t.stale')).toBe(false)
    expect(removed).toEqual(['zyklus-open:t.stale'])
  })

  it('a removeItem that throws too does not break the write', () => {
    const boom = () => {
      throw new Error('no')
    }
    vi.stubGlobal('localStorage', { getItem: () => '0', setItem: boom, removeItem: boom })
    expect(() => writeOpen('t.both', true)).not.toThrow()
    expect(readOpen('t.both')).toBe(true)
  })
})
