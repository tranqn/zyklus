import { describe, expect, it } from 'vitest'
import { cn } from '@/lib/utils'
import { toggleVariants } from '../ui/toggle'

/** the classes the component ends up with: cn() merges them as Toggle and ToggleGroupItem do */
const classes = (opts: Parameters<typeof toggleVariants>[0]) => cn(toggleVariants(opts)).split(/\s+/)

describe('toggle variants', () => {
  it('a segment keeps its narrow padding below 400 px, whatever the size', () => {
    for (const size of [undefined, 'default', 'sm', 'lg'] as const) {
      const c = classes({ variant: 'segment', size })
      expect(c).toContain('px-1')
      expect(c).toContain('min-[400px]:px-3')
      expect(c.filter((x) => /^px-/.test(x))).toEqual(['px-1'])
    }
  })

  it('a chip keeps the padding of its size', () => {
    expect(classes({}).filter((x) => /^px-/.test(x))).toEqual(['px-3.5'])
    expect(classes({ size: 'lg' }).filter((x) => /^px-/.test(x))).toEqual(['px-4'])
  })
})
