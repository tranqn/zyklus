import { describe, expect, it } from 'vitest'
import { LEGAL_DOCS, NATIVE_PRIVACY } from '../../i18n/content/legal'
import { LANGS } from '../../i18n'

describe('privacy notice of the native apps', () => {
  it.each(LANGS)('%s: keychain/keystore and an app file instead of the browser, same structure as the web notice', (lang) => {
    const web = LEGAL_DOCS[lang].datenschutz
    const native = NATIVE_PRIVACY[lang]
    const text = JSON.stringify(native)
    expect(native.sections.map((s) => s.title.split(' ')[0])).toEqual(web.sections.map((s) => s.title.split(' ')[0]))
    expect(text).toMatch(/Keychain/)
    expect(text).toMatch(/Keystore/)
    expect(text).not.toMatch(/localStorage/)
    expect(text).not.toMatch(/httpOnly/)
    // the web notice itself is untouched
    expect(JSON.stringify(web)).toMatch(/localStorage/)
  })

  it.each(LANGS)('%s: the web notice names the sign-in draft in sessionStorage, the native one does not', (lang) => {
    const section5 = (doc: (typeof LEGAL_DOCS)[typeof lang]['datenschutz']) => JSON.stringify(doc.sections.find((s) => s.title.startsWith('5.')))
    expect(section5(LEGAL_DOCS[lang].datenschutz)).toMatch(/sessionStorage/)
    expect(JSON.stringify(NATIVE_PRIVACY[lang])).not.toMatch(/sessionStorage/)
  })
})
