import { describe, expect, it } from 'vitest'
import { mealSpans } from '../mealGrid'

describe('mealSpans: columns each meal takes in the 2-column grid, order kept', () => {
  it('all closed: 2 x 2', () => {
    expect(mealSpans([false, false, false, false])).toEqual([1, 1, 1, 1])
  })
  it('an open meal takes a full row', () => {
    expect(mealSpans([true, false, false, false])).toEqual([2, 1, 1, 2])
  })
  it('a closed meal without a partner before the open one spans the row', () => {
    expect(mealSpans([false, true, false, false])).toEqual([2, 2, 1, 1])
  })
  it('a lone closed meal at the end spans the row', () => {
    expect(mealSpans([false, false, true, false])).toEqual([1, 1, 2, 2])
    expect(mealSpans([false, false, false, true])).toEqual([1, 1, 2, 2])
  })
  it('three closed in a row: a pair, then one full-width', () => {
    expect(mealSpans([false, false, false, true])).toEqual([1, 1, 2, 2])
  })
  it('several open', () => {
    expect(mealSpans([true, false, true, false])).toEqual([2, 2, 2, 2])
    expect(mealSpans([false, true, true, false])).toEqual([2, 2, 2, 2])
    expect(mealSpans([true, true, true, true])).toEqual([2, 2, 2, 2])
  })
  it('never leaves a hole: every row adds up to 2', () => {
    for (let n = 0; n < 16; n++) {
      const open = [0, 1, 2, 3].map((i) => !!(n & (1 << i)))
      const spans = mealSpans(open)
      let col = 0
      spans.forEach((sp, i) => {
        expect(open[i] ? sp === 2 : true).toBe(true)
        col += sp
        expect(col <= 2).toBe(true)
        if (col === 2) col = 0
      })
      expect(col).toBe(0)
    }
  })
})
