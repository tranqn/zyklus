/** e2e/env.ts: the ports end up in directory names that each run deletes, so only real port numbers pass. */
import { describe, expect, it } from 'vitest'
import { port } from '../e2e/env.ts'

describe('e2e ports', () => {
  it('takes the default or a port number from 1 to 65535', () => {
    expect(port('E2E_API_PORT', undefined, '8787')).toBe('8787')
    expect(port('E2E_API_PORT', '8797', '8787')).toBe('8797')
    expect(port('E2E_API_PORT', '1', '8787')).toBe('1')
    expect(port('E2E_API_PORT', '65535', '8787')).toBe('65535')
    // written the same way every time, so the default port keeps its default directories
    expect(port('E2E_API_PORT', '08787', '8787')).toBe('8787')
  })

  it('refuses anything else before it reaches an rm -rf path', () => {
    for (const v of ['', '0', '65536', '-1', '1.5', ' 8797', '8797 ', '../x', '8797/../..', '1e3', '0x10', '*']) {
      expect(() => port('E2E_API_PORT', v, '8787'), JSON.stringify(v)).toThrow(/E2E_API_PORT must be a port number/)
    }
  })
})
