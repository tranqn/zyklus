import { describe, expect, it } from 'vitest'
import { LABEL_KEYS, LABELS, type AuditLang } from '../../../e2e/labels'
import { translate } from '../index'

// e2e/ux-audit.spec.ts clicks through the app by these texts in three languages
describe('e2e labels', () => {
  for (const lang of ['de', 'en', 'vi'] as AuditLang[]) {
    it(`${lang}: every label is still what the app says`, () => {
      for (const [name, [key, vars, cut]] of Object.entries(LABEL_KEYS)) {
        let text = translate(lang, key, vars)
        if (cut) text = text.slice(0, text.indexOf(cut))
        expect(LABELS[lang][name], `${lang} ${name} (${key})`).toBe(text)
      }
      expect(Object.keys(LABELS[lang]).sort()).toEqual(Object.keys(LABEL_KEYS).sort())
    })
  }
})
