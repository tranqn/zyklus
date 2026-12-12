/*
 * kcal plausibility: Open Food Facts conversion (recorded responses, no network) and the check that
 * warns before a product with implausible values is logged. Built-in foods must pass the same check.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FOODS, kcalCheck } from '../foods'
import { macrosOf } from '../nutrition'
import { kcalIssue, macroKcal } from '../plausibility'
import { toFood } from '../openfoodfacts'

type Hit = Parameters<typeof toFood>[0]
const fixture = <T>(name: string): T => JSON.parse(readFileSync(new URL(`./fixtures/off/${name}`, import.meta.url), 'utf8')) as T
const hits = (name: string) => fixture<{ hits: Hit[] }>(name).hits
const hit = (name: string, code: string) => hits(name).find((h) => h.code === code)!

describe('Open Food Facts: the "Schoko Capuccino" case', () => {
  // 4306188393818, no brand, 500 g powder: OFF states 1 kcal / 8.5 kJ / 0.2 g protein / 0.3 g carbs per 100 g
  const product = fixture<{ product: Hit }>('product-4306188393818-schoko-capuccino.json').product

  it('takes the label values as they are, so 50 g come to 0.5 kcal, shown as 1', () => {
    const f = toFood(product)!
    expect(f.per100).toEqual({ kcal: 1, protein: 0.2, carbs: 0.3, fat: 0 })
    expect(Math.round(macrosOf({ grams: 50, per100: f.per100 }).kcal)).toBe(1)
  })

  it('the values agree with each other, so only the near-zero check can catch them', () => {
    const f = toFood(product)!
    expect(Math.abs(f.per100.kcal - macroKcal(f.per100))).toBeLessThan(5)
    expect(kcalCheck(f)).toBe('nearZero')
  })

  it('the search result the user picks is flagged before logging', () => {
    const f = toFood(hit('search-schoko-capuccino.json', '4306188393818'))!
    expect(kcalCheck(f)).toBe('nearZero')
  })
})

describe('Open Food Facts: energy conversion', () => {
  const edge = 'search-hits-energy-edge-cases.json'

  it('converts kJ when kcal is missing (search hits carry energy-kj_100g, never energy_100g)', () => {
    expect(toFood(hit(edge, '4056631000090'))?.per100.kcal).toBe(Math.round(1558 / 4.184))
    expect(toFood(hit(edge, '4041256000235'))?.per100.kcal).toBe(Math.round(191 / 4.184))
  })

  it('still reads energy_100g (kJ) from a barcode lookup', () => {
    expect(toFood({ code: '1', product_name: 'X', nutriments: { energy_100g: 418.4, carbohydrates_100g: 25 } })?.per100.kcal).toBe(100)
  })

  it('when kcal and kJ contradict each other, takes the one the macros confirm', () => {
    // 4260568680786 "Kakao": 330 kcal but 658.6 kJ (= 157 kcal); macros give 158 kcal
    const f = toFood(hit(edge, '4260568680786'))!
    expect(f.per100.kcal).toBe(157)
    expect(kcalCheck(f)).toBeUndefined()
  })

  it('keeps kcal when kJ only differs by rounding', () => {
    const f = toFood(hit('search-schoko-cappuccino.json', '4052700068398'))! // 388 kcal, 1631.1 kJ
    expect(f.per100.kcal).toBe(388)
  })

  it('does not treat prepared or per-serving values as values per 100 g of the product as sold', () => {
    // 4047247382120 Moreno "Cappuccino caramel": only *_prepared_100g and *_prepared_serving
    expect(toFood(fixture<{ product: Hit }>('product-4047247382120-prepared-only.json').product)).toBeUndefined()
    expect(toFood({ code: '1', product_name: 'X', serving_quantity: 20, nutriments: { 'energy-kcal_serving': 80, proteins_serving: 2 } })).toBeUndefined()
  })

  it('strips the taxonomy prefix the search API puts on brands ("xx:aldi")', () => {
    const f = toFood(hit('search-schoko-cappuccino.json', '4047247382144'))!
    expect(f.brand).toBe('aldi')
  })
})

describe('kcalIssue', () => {
  const m = (kcal: number, protein: number, carbs: number, fat: number) => ({ kcal, protein, carbs, fat })

  it('passes ordinary labels, including fibre-rich and lean ones', () => {
    expect(kcalIssue(m(372, 4.9, 78.4, 3.6))).toBeUndefined() // Krüger Schoko Cappuccino powder
    expect(kcalIssue(m(35, 0.7, 5.5, 1))).toBeUndefined() // prepared cappuccino
    expect(kcalIssue(m(46, 0.7, 10, 0.2))).toBeUndefined() // orange juice
  })

  it('flags kJ entered as kcal, values per serving entered as per 100 g, and impossible values', () => {
    expect(kcalIssue(m(1614, 7.1, 74.3, 5))).toBe('impossible') // kJ in the kcal field
    expect(kcalIssue(m(52, 4.9, 78.4, 3.6))).toBe('mismatch') // kcal of a 14 g serving, macros per 100 g
    expect(kcalIssue(m(380, 60, 50, 10))).toBe('impossible') // 120 g of macros in 100 g
  })

  it('reports near-zero energy, and a large gap to the macros as a mismatch instead', () => {
    expect(kcalIssue(m(1, 0.2, 0.3, 0))).toBe('nearZero')
    expect(kcalIssue(m(1, 7, 75, 5))).toBe('mismatch')
  })
})

describe('built-in foods', () => {
  // where the 4/4/9 estimate cannot see the energy source, with the reason
  const EXPLAINED: Record<string, string> = { mirin: 'about 11 g alcohol per 100 g (7 kcal/g)' }

  it('every built-in food passes the plausibility check', () => {
    const bad = FOODS.filter((f) => !EXPLAINED[f.id] && kcalIssue(f.per100)).map((f) => `${f.id}: ${f.per100.kcal} kcal, estimate ${Math.round(macroKcal(f.per100))}`)
    expect(bad).toEqual([])
  })

  it('built-in foods never show the warning in the app', () => {
    expect(FOODS.filter((f) => kcalCheck(f))).toEqual([])
  })
})

describe('recorded sample of 245 breakfast and drink products', () => {
  const sample = hits('search-sample-breakfast.json')
  const foods = sample.map((h) => toFood(h)).filter((f) => !!f)

  it('takes the kJ value when kcal contradicts it and the macros side with kJ', () => {
    // 8719326331058 "Proteinpulver": 122 kcal but 2103 kJ (= 503 kcal); macros give 506 kcal
    expect(foods.find((f) => f.barcode === '8719326331058')?.per100.kcal).toBe(503)
  })

  it('converts every product that states any energy value', () => {
    const withEnergy = sample.filter((h) => ['energy-kcal_100g', 'energy-kj_100g', 'energy_100g'].some((k) => Number(h.nutriments?.[k]) > 0) && (h.product_name || h.product_name_de || h.product_name_en))
    expect(foods.length).toBe(withEnergy.length)
  })

  it('flags only the products whose label values do not add up', () => {
    const flagged = foods.filter((f) => kcalCheck(f)).map((f) => `${f.barcode} ${kcalCheck(f)}`)
    // all three state energy but no (or almost no) macros
    expect(flagged.sort()).toEqual(['4000539918780 mismatch', '4041256000235 mismatch', '42454151 mismatch'])
  })
})
