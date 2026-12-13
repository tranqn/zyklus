import { describe, expect, it } from 'vitest'
import { translate } from '../index'

describe('progression notes', () => {
  it('state last time and encourage one more rep', () => {
    expect(translate('de', 'program.note.beat_last', { last: 7 })).toBe(
      'Gleiches Gewicht. Letztes Mal: 7 Wdh. Mach heute eine Wiederholung mehr, du schaffst das!',
    )
    expect(translate('de', 'program.note.beat_last_bw', { last: 11 })).toContain('Letztes Mal: 11 Wdh.')
    for (const lang of ['en', 'vi'] as const) {
      expect(translate(lang, 'program.note.beat_last', { last: 7 })).toContain('7')
      expect(translate(lang, 'program.note.beat_last_bw', { last: 11 })).toContain('11')
    }
  })
})
