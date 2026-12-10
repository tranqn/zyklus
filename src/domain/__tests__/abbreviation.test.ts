import { describe, expect, it } from 'vitest'
import { abbreviation } from '../abbreviation'

describe('abbreviation', () => {
  it('uses the initials of up to three words', () => {
    expect(abbreviation('Kabel-Crossover tief')).toBe('KCT')
    expect(abbreviation('Bankdrücken (Langhantel)')).toBe('BL')
    expect(abbreviation('Eins zwei drei vier')).toBe('EZD')
  })
  it('uses the start of a single word', () => {
    expect(abbreviation('Burpees')).toBe('BUR')
    expect(abbreviation('Ab')).toBe('AB')
  })
  it('copes with odd names', () => {
    expect(abbreviation('')).toBe('')
    expect(abbreviation('123 !!')).toBe('')
    expect(abbreviation('Übung')).toBe('ÜBU')
  })
})
