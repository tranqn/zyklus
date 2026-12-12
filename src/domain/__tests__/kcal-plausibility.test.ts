/*
 * kcal plausibility: Open Food Facts conversion (recorded responses, no network) and the check that
 * warns before a product with implausible values is logged. Built-in foods must pass the same check.
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { FOODS, kcalCheck, recentAsFood } from '../foods'
import { macrosOf } from '../nutrition'
import { kcalIssue, macroKcal } from '../plausibility'
import { humanBrand, offCopyPatch, refreshOffCopy, toFood } from '../openfoodfacts'
import type { Food, FoodEntry } from '../types'

type Hit = Parameters<typeof toFood>[0]
const fixture = <T>(name: string): T => JSON.parse(readFileSync(new URL(`./fixtures/off/${name}`, import.meta.url), 'utf8')) as T
const hits = (name: string) => fixture<{ hits: Hit[] }>(name).hits
const hit = (name: string, code: string) => hits(name).find((h) => h.code === code)!
const product = (name: string) => fixture<{ product: Hit }>(name).product

describe('Open Food Facts: the "Schoko Capuccino" case', () => {
  // 4306188393818, no brand, "500g" powder: OFF states 1 kcal / 8.5 kJ / 0.2 g protein / 0.3 g carbs per 100 g
  const capuccino = product('product-4306188393818-schoko-capuccino.json')

  it('takes the label values as they are, so 50 g come to 0.5 kcal, shown as 1', () => {
    const f = toFood(capuccino)!
    expect(f.per100).toEqual({ kcal: 1, protein: 0.2, carbs: 0.3, fat: 0 })
    expect(Math.round(macrosOf({ grams: 50, per100: f.per100 }).kcal)).toBe(1)
  })

  it('the values agree with each other, so only the near-zero check can catch them', () => {
    const f = toFood(capuccino)!
    expect(Math.abs(f.per100.kcal - macroKcal(f.per100))).toBeLessThan(5)
    expect(kcalCheck(f)).toBe('nearZero')
  })

  it('the search result the user picks is flagged before logging', () => {
    expect(kcalCheck(toFood(hit('search-schoko-capuccino.json', '4306188393818'))!)).toBe('nearZero')
  })
})

describe('near-zero energy: only for solids sold by weight', () => {
  const near = 'search-hits-near-zero-and-alcohol.json'

  it('no hint for a diet cola sold as "1,5 l"', () => {
    const cola = toFood(hit(near, '10001776'))! // 0.2 kcal
    expect(cola.per100.kcal).toBe(0) // rounded; still logged, it is a real product
    expect(kcalCheck(cola)).toBeUndefined()
  })

  it('no hint for herbal tea bags, though they are sold by weight', () => {
    expect(kcalCheck(toFood(hit(near, '4001257153002'))!)).toBeUndefined()
  })

  it('no hint for an own food: the user typed the value', () => {
    expect(kcalCheck({ id: 'eigen-1', custom: true, per100: { kcal: 2, protein: 0.2, carbs: 0.2, fat: 0 } })).toBeUndefined()
  })

  it('an old saved copy without the new facts keeps the hint', () => {
    const { offCheck: _, ...legacy } = toFood(product('product-4306188393818-schoko-capuccino.json'))!
    expect(kcalCheck(legacy)).toBe('nearZero')
  })
})

describe('mismatch: alcohol, polyols, fibre, missing macros', () => {
  const near = 'search-hits-near-zero-and-alcohol.json'

  it('no mismatch hint for wine (alcohol_100g 14.5, 85 kcal, 3 g carbs)', () => {
    const wine = toFood(hit(near, '8005286032853'))!
    expect(kcalIssue(wine.per100)).toBe('mismatch') // what the bare estimate would say
    expect(kcalCheck(wine)).toBeUndefined()
  })

  it('no mismatch hint for an alcoholic-beverage category without an alcohol value', () => {
    const h = hit(near, '8005286032853')
    const { alcohol_100g: _, ...nutriments } = h.nutriments!
    expect(kcalCheck(toFood({ ...h, nutriments })!)).toBeUndefined()
  })

  it('alcohol does not hide impossible values', () => {
    expect(kcalCheck({ id: 'off-1', offCheck: { alcoholic: true }, per100: { kcal: 1200, protein: 0, carbs: 3, fat: 0 } })).toBe('impossible')
  })

  it('counts polyols at 2.4 kcal/g (sugar-free gum, 69 g polyols in 71 g carbs, 177 kcal)', () => {
    const gum = toFood(product('product-7613269195344-polyols.json'))!
    expect(kcalIssue(gum.per100)).toBe('mismatch')
    expect(kcalCheck(gum)).toBeUndefined()
  })

  it('counts erythritol as 0 kcal/g', () => {
    const f = toFood({ code: '1', product_name: 'Erythrit-Schoko', quantity: '100 g', nutriments: { 'energy-kcal_100g': 260, proteins_100g: 6, carbohydrates_100g: 60, polyols_100g: 50, erythritol_100g: 50, fat_100g: 20 } })!
    expect(kcalCheck(f)).toBeUndefined() // 4*6 + 4*10 + 0*50 + 9*20 = 244
  })

  it('counts fibre at 2 kcal/g', () => {
    expect(toFood(hit(near, '4012970011166'))!.offCheck?.adjust).toBe(60) // 30 g fibre
  })

  it('no mismatch when protein, carbs and fat are all missing or zero', () => {
    expect(kcalCheck(toFood({ code: '1', product_name: 'Heiße Schokolade', nutriments: { 'energy-kcal_100g': 107 } })!)).toBeUndefined()
    expect(kcalCheck({ id: 'eigen-1', custom: true, per100: { kcal: 380, protein: 0, carbs: 0, fat: 0 } })).toBeUndefined()
  })

  it('no mismatch when only some macros are stated', () => {
    expect(kcalCheck(toFood({ code: '1', product_name: 'Milch', quantity: '1 l', nutriments: { 'energy-kcal_100g': 71, fat_100g: 1.7 } })!)).toBeUndefined()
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

  it('when kcal and kJ contradict each other and all macros are stated, takes the one the macros confirm', () => {
    // 4260568680786 "Kakao": 330 kcal but 658.6 kJ (= 157 kcal); macros give 158 kcal
    const f = toFood(hit(edge, '4260568680786'))!
    expect(f.per100.kcal).toBe(157)
    expect(kcalCheck(f)).toBeUndefined()
  })

  it('with incomplete macros it keeps kcal and flags the contradiction', () => {
    const f = toFood({ code: '1', product_name: 'X', quantity: '500 g', nutriments: { 'energy-kcal_100g': 400, 'energy-kj_100g': 400, proteins_100g: 10 } })!
    expect(f.per100.kcal).toBe(400)
    expect(kcalCheck(f)).toBe('energyConflict')
    expect(f.offCheck?.kcalFromKj).toBe(96)
  })

  it('keeps kcal when kJ only differs by rounding', () => {
    expect(toFood(hit('search-schoko-cappuccino.json', '4052700068398'))!.per100.kcal).toBe(388) // 1631.1 kJ
  })

  it('does not treat prepared or per-serving values as values per 100 g of the product as sold', () => {
    // 4047247382120 Moreno "Cappuccino caramel": only *_prepared_100g and *_prepared_serving
    expect(toFood(product('product-4047247382120-prepared-only.json'))).toBeUndefined()
    expect(toFood({ code: '1', product_name: 'X', serving_quantity: 20, nutriments: { 'energy-kcal_serving': 80, proteins_serving: 2 } })).toBeUndefined()
  })
})

describe('Open Food Facts: brands', () => {
  it('turns the search API brand tags into readable names', () => {
    expect(toFood(hit('search-schoko-cappuccino.json', '4047247382144'))!.brand).toBe('Aldi') // "xx:aldi"
    expect(humanBrand('xx:deutsch-extrakt-kaffee')).toBe('Deutsch Extrakt Kaffee')
    expect(humanBrand('xx:K-Classic')).toBe('K-Classic')
    expect(humanBrand('kruger-family')).toBe('Kruger Family')
  })

  it('keeps the label text the product API returns', () => {
    expect(toFood(product('product-7613269195344-polyols.json'))!.brand).toBe('M Budget')
    expect(humanBrand('Dontodent')).toBe('Dontodent')
  })
})

describe('saved Open Food Facts copies', () => {
  const capuccino = product('product-4306188393818-schoko-capuccino.json')
  const saved: Food = { ...toFood(capuccino)!, per100: { kcal: 1, protein: 0.2, carbs: 0.3, fat: 0 }, offCheck: undefined }

  it('a fresh lookup that differs gives a patch for the stored copy', async () => {
    const fresh = { ...toFood(capuccino)!, per100: { kcal: 380, protein: 6, carbs: 70, fat: 8 } }
    expect(offCopyPatch(saved, fresh)).toEqual({ name: fresh.name, brand: fresh.brand, per100: fresh.per100, offCheck: fresh.offCheck })
    expect(await refreshOffCopy(saved, async () => fresh)).toEqual(offCopyPatch(saved, fresh))
  })

  it('no patch when nothing changed', () => {
    const same = toFood(capuccino)!
    expect(offCopyPatch(same, toFood(capuccino)!)).toBeUndefined()
  })

  it('without a network the copy stays and still shows the hint', async () => {
    expect(await refreshOffCopy(saved, async () => Promise.reject(new TypeError('Failed to fetch')))).toBeUndefined()
    expect(kcalCheck(saved)).toBe('nearZero')
  })

  it('an own food or one the user edited is never refreshed from Open Food Facts', async () => {
    let asked = false
    const lookup = async () => ((asked = true), toFood(capuccino))
    expect(await refreshOffCopy({ ...saved, custom: true }, lookup)).toBeUndefined()
    expect(await refreshOffCopy({ id: 'eigen-1', name: 'X', custom: true, per100: saved.per100 }, lookup)).toBeUndefined()
    expect(asked).toBe(false)
  })
})

describe('recent foods', () => {
  it('a recent built-in food uses today\'s values, not the logged snapshot', () => {
    const entry: FoodEntry = { id: 'e1', date: '2026-12-01', meal: 'fruehstueck', foodId: 'kakao', name: 'Kakaopulver (ungesüßt)', grams: 5, per100: { kcal: 360, protein: 20, carbs: 11, fat: 11 } }
    const f = recentAsFood(entry, new Map(FOODS.map((x) => [x.id, x])), 'zuletzt')
    expect(f.per100.fat).toBe(21)
    expect(f.portion).toBe(5)
    expect(f.portionLabel).toBe('zuletzt')
  })

  it('an entry without a known food keeps its snapshot and is not checked', () => {
    const entry: FoodEntry = { id: 'e2', date: '2026-12-01', meal: 'mittag', name: 'Rezept', grams: 300, per100: { kcal: 2, protein: 1, carbs: 0, fat: 0 } }
    const f = recentAsFood(entry, new Map(), 'zuletzt')
    expect(f.per100.kcal).toBe(2)
    expect(kcalCheck(f)).toBeUndefined()
  })
})

describe('kcalIssue', () => {
  const m = (kcal: number, protein: number, carbs: number, fat: number) => ({ kcal, protein, carbs, fat })

  it('passes ordinary labels', () => {
    expect(kcalIssue(m(372, 4.9, 78.4, 3.6))).toBeUndefined() // Krüger Schoko Cappuccino powder
    expect(kcalIssue(m(35, 0.7, 5.5, 1))).toBeUndefined() // prepared cappuccino
    expect(kcalIssue(m(46, 0.7, 10, 0.2))).toBeUndefined() // orange juice
  })

  it('flags kJ entered as kcal, values per serving entered as per 100 g, and impossible values', () => {
    expect(kcalIssue(m(1614, 7.1, 74.3, 5))).toBe('impossible') // kJ in the kcal field
    expect(kcalIssue(m(52, 4.9, 78.4, 3.6))).toBe('mismatch') // kcal of a 14 g serving, macros per 100 g
    expect(kcalIssue(m(380, 60, 50, 10))).toBe('impossible') // 120 g of macros in 100 g
  })

  it('"impossible" starts above 905 kcal, the same 5 % slack as the macros', () => {
    expect(kcalIssue(m(905, 0, 0, 100))).toBeUndefined()
    expect(kcalIssue(m(906, 0, 0, 100))).toBe('impossible')
  })

  it('reports near-zero energy, and a large gap to the macros as a mismatch instead', () => {
    expect(kcalIssue(m(1, 0.2, 0.3, 0))).toBe('nearZero')
    expect(kcalIssue(m(1, 0.2, 0.3, 0), { nearZero: false })).toBeUndefined()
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

  it('flags none of the recorded breakfast products', () => {
    // the three earlier hits (energy without macros) are no longer flagged, see "missing macros"
    expect(foods.filter((f) => kcalCheck(f)).map((f) => `${f.barcode} ${kcalCheck(f)}`)).toEqual([])
  })
})
