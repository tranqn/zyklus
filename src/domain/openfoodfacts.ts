import { MICRO_UNIT, type MicroId, type Micros } from './micronutrients'
import { macroKcal } from './plausibility'
import type { Food, OffCheck } from './types'

const BASE = 'https://world.openfoodfacts.org'
// `nutriments` is the whole object, so the micronutrients come along without asking for each one
// quantity and categories feed the plausibility check: the search API names its category tags
// `categories`, the product API `categories_tags` (there `categories` is a text)
const FIELDS = 'code,product_name,product_name_de,product_name_en,product_name_vi,brands,nutriments,serving_quantity,quantity,product_quantity_unit,categories,categories_tags'

interface OffProduct {
  code?: string
  product_name?: string
  product_name_de?: string
  product_name_en?: string
  product_name_vi?: string
  brands?: string | string[]
  serving_quantity?: number | string
  quantity?: string
  product_quantity_unit?: string
  categories?: string | string[]
  categories_tags?: string[]
  nutriments?: Record<string, number | string | undefined>
}

function num(v: unknown): number {
  const n = typeof v === 'string' ? parseFloat(v) : typeof v === 'number' ? v : NaN
  return Number.isFinite(n) ? n : 0
}

/** The Open Food Facts key per nutrient; what is not listed here is not asked for. */
const OFF_KEY: Record<MicroId, string> = {
  iron: 'iron',
  calcium: 'calcium',
  magnesium: 'magnesium',
  zinc: 'zinc',
  potassium: 'potassium',
  sodium: 'sodium',
  iodine: 'iodine',
  vitaminD: 'vitamin-d',
  vitaminB12: 'vitamin-b12',
  folate: 'vitamin-b9',
  vitaminC: 'vitamin-c',
}

/** Highest value per 100 g that is still believable; above it the unit was wrong, not the food. */
const PLAUSIBLE: Record<MicroId, number> = {
  iron: 100,
  calcium: 2000,
  magnesium: 1000,
  zinc: 100,
  potassium: 5000,
  sodium: 10000,
  iodine: 10000,
  vitaminD: 2000,
  vitaminB12: 1000,
  folate: 5000,
  vitaminC: 5000,
}

const FACTOR: Record<string, number> = { g: 1000, mg: 1, µg: 0.001, mcg: 0.001, ug: 0.001 }

/*
 * Micronutrients from a product. Every value is crowd-sourced from a label, so two things are
 * refused rather than guessed: a value whose unit Open Food Facts does not state (its `_100g`
 * fields are documented as grams, but the data does not always keep to it, and a factor of 1000
 * in a deficiency view is worse than no value at all), and a value that comes out implausible
 * for 100 g of food. What is refused stays unknown, never zero.
 */
function offMicros(n: Record<string, number | string | undefined>): Micros | undefined {
  const out: Micros = {}
  for (const id of Object.keys(OFF_KEY) as MicroId[]) {
    const key = OFF_KEY[id]
    const raw = n[`${key}_100g`]
    if (raw === undefined || raw === '') continue
    const unit = String(n[`${key}_unit`] ?? '').trim().toLowerCase()
    const perMg = FACTOR[unit]
    if (!perMg) continue
    const mg = num(raw) * perMg
    if (!mg && num(raw) !== 0) continue
    const value = MICRO_UNIT[id] === 'mg' ? mg : mg * 1000
    if (value < 0 || value > PLAUSIBLE[id]) continue
    out[id] = Math.round(value * 1000) / 1000
  }
  return Object.keys(out).length ? out : undefined
}

type Nutriments = Record<string, number | string | undefined>

const has = (n: Nutriments, key: string) => n[key] !== undefined && n[key] !== '' && Number.isFinite(Number(n[key]))

/*
 * Energy per 100 g of the product as sold. Only the `_100g` fields count: `_serving` and
 * `_prepared_*` values describe another amount or another food (the powder stirred into milk), and
 * a product that has only those is left out rather than logged with the wrong base. kcal comes
 * first; kJ (`energy-kj_100g` in search hits, `energy_100g` in the product API) is converted when
 * kcal is missing. When both are there and contradict each other, someone typed one of them
 * wrong (often kJ into the kcal field): with all three macros stated the one they confirm wins,
 * otherwise kcal stays and the contradiction is passed on for the hint.
 */
function energyKcal(n: Nutriments, estimate: number | undefined): { kcal: number; kcalFromKj?: number } {
  const kcal = num(n['energy-kcal_100g'])
  const fromKj = (num(n['energy-kj_100g']) || num(n['energy_100g'])) / 4.184
  if (!kcal || !fromKj) return { kcal: kcal || fromKj }
  if (Math.abs(kcal - fromKj) <= Math.max(5, 0.15 * Math.max(kcal, fromKj))) return { kcal }
  if (estimate === undefined || !estimate) return { kcal, kcalFromKj: Math.round(fromKj) }
  return { kcal: Math.abs(fromKj - estimate) < Math.abs(kcal - estimate) ? fromKj : kcal }
}

/** EU energy factors the 4/4/9 estimate lacks: fibre 2 kcal/g, polyols 2.4 instead of 4, erythritol 0. */
function estimateAdjust(n: Nutriments): number {
  const fibre = num(n['fiber_100g'])
  const polyols = num(n['polyols_100g'])
  const erythritol = Math.min(num(n['erythritol_100g']), polyols)
  return Math.round((2 * fibre - 4 * polyols + 2.4 * (polyols - erythritol)) * 10) / 10
}

const NEAR_ZERO_FINE = ['en:teas', 'en:herbal-teas', 'en:infusions', 'en:waters', 'en:sweeteners', 'en:salts', 'en:spices']

/*
 * Near-zero energy is only suspicious in a solid sold by weight ("500 g"); drinks ("1,5 l") and a
 * quantity nobody entered are left alone, and so are teas, waters, sweeteners, salts, spices and
 * plain coffee (beans, ground), which really have next to none. Instant coffee and cappuccino
 * powders are coffees too, but not plain ones.
 */
function nearZeroSuspect(p: OffProduct, cats: string[]): boolean {
  const unit = (p.product_quantity_unit ?? '').trim().toLowerCase()
  const byWeight = unit ? unit === 'g' || unit === 'kg' : /\d\s*(g|kg|gramm?)\b/i.test(p.quantity ?? '') && !/\d\s*(ml|cl|l)\b/i.test(p.quantity ?? '')
  if (!byWeight) return false
  if (cats.some((c) => NEAR_ZERO_FINE.includes(c))) return false
  const plainCoffee = cats.includes('en:coffees') && !cats.some((c) => /instant|cappuc|powder|beverage-preparations/.test(c) && c !== 'en:beverages-and-beverages-preparations')
  return !plainCoffee
}

/** Search hits carry brand tags ("xx:aldi", "kruger-family"), the product API the label text ("M Budget"). */
export function humanBrand(raw: string): string {
  const tagged = /^[a-z]{2}:/.test(raw)
  const s = raw.replace(/^[a-z]{2}:/, '').trim()
  if (s !== s.toLowerCase() || (!tagged && !s.includes('-'))) return s
  return s
    .split(/[-\s]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function toFood(p: OffProduct, lang: 'de' | 'en' | 'vi' = 'de'): Food | undefined {
  const n = p.nutriments ?? {}
  const name = (p[`product_name_${lang}`] || p.product_name || p.product_name_de || p.product_name_en || '').trim()
  const macros = { protein: num(n['proteins_100g']), carbs: num(n['carbohydrates_100g']), fat: num(n['fat_100g']) }
  const complete = ['proteins_100g', 'carbohydrates_100g', 'fat_100g'].every((k) => has(n, k))
  const adjust = estimateAdjust(n)
  const { kcal, kcalFromKj } = energyKcal(n, complete ? macroKcal(macros, adjust) : undefined)
  if (!name || !kcal) return undefined
  const cats = [...(Array.isArray(p.categories_tags) ? p.categories_tags : []), ...(Array.isArray(p.categories) ? p.categories : [])]
  const check: OffCheck = {}
  if (adjust) check.adjust = adjust
  if (num(n['alcohol_100g']) > 0 || num(n['alcohol']) > 0 || cats.includes('en:alcoholic-beverages')) check.alcoholic = true
  if (nearZeroSuspect(p, cats)) check.nearZeroSuspect = true
  if (!complete) check.macrosIncomplete = true
  if (kcalFromKj !== undefined) check.kcalFromKj = kcalFromKj
  const portion = num(p.serving_quantity)
  const brand = (Array.isArray(p.brands) ? p.brands[0] : p.brands?.split(',')[0])?.trim()
  return {
    id: `off-${p.code}`,
    name,
    brand: brand ? humanBrand(brand) || undefined : undefined,
    barcode: p.code,
    per100: { kcal: Math.round(kcal), ...macros },
    micros: offMicros(n),
    portion: portion > 0 ? portion : undefined,
    portionLabel: portion > 0 ? '1 Portion' : undefined,
    offCheck: check,
  }
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null)

/**
 * What to change in a saved Open Food Facts copy after a fresh lookup: name, brand, values and the
 * plausibility facts, when any of them differ. A food the user typed or edited (`custom`) is
 * theirs and never overwritten.
 */
export function offCopyPatch(saved: Food, fresh: Food | undefined): Partial<Food> | undefined {
  if (!fresh || saved.custom || !saved.id.startsWith('off-') || fresh.id !== saved.id) return undefined
  const patch = { name: fresh.name, brand: fresh.brand, per100: fresh.per100, offCheck: fresh.offCheck }
  return same(patch, { name: saved.name, brand: saved.brand, per100: saved.per100, offCheck: saved.offCheck }) ? undefined : patch
}

/** Look a saved copy up again; offline or on any error the copy stays as it is (undefined). */
export async function refreshOffCopy(saved: Food, lookup: (code: string) => Promise<Food | undefined> = lookupBarcode): Promise<Partial<Food> | undefined> {
  if (saved.custom || !saved.id.startsWith('off-')) return undefined
  const code = saved.barcode ?? saved.id.slice(4)
  try {
    return offCopyPatch(saved, await lookup(code))
  } catch {
    return undefined
  }
}

/**
 * Search runs through a same-origin proxy (/off/* -> search.openfoodfacts.org),
 * because the OFF search APIs send no CORS headers. Caddy serves it in
 * production, the Vite dev server in development.
 */
export async function searchOff(query: string, signal?: AbortSignal, lang: 'de' | 'en' | 'vi' = 'de'): Promise<Food[]> {
  const url = `/off/search?q=${encodeURIComponent(query)}&page_size=25&langs=${lang}&fields=${FIELDS}`
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Open Food Facts antwortet nicht (${res.status})`)
  const data = (await res.json()) as { hits?: OffProduct[] }
  return (data.hits ?? []).map((h) => toFood(h, lang)).filter((f): f is Food => !!f)
}

export async function lookupBarcode(code: string, lang: 'de' | 'en' | 'vi' = 'de'): Promise<Food | undefined> {
  const res = await fetch(`${BASE}/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`)
  if (res.status === 404) return undefined
  if (!res.ok) throw new Error(`Open Food Facts antwortet nicht (${res.status})`)
  const data = (await res.json()) as { status?: number; product?: OffProduct }
  if (!data.product) return undefined
  return toFood({ ...data.product, code }, lang)
}
