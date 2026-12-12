import type { Macros } from './types'

/**
 * Do the energy and the macros of 100 g fit together? Open Food Facts values are typed in by hand
 * from a label, so a product can come with kJ in the kcal field, values per serving in the
 * per-100-g fields, or simply the wrong numbers. The answer is a hint for the person, never a
 * silent correction: the 4/4/9 estimate misses alcohol and anything the label does not state, so
 * replacing a label value with it would break correct products.
 */
export type KcalIssue = 'impossible' | 'energyConflict' | 'mismatch' | 'nearZero'

/** Below this many kcal per 100 g only water, tea, black coffee and sugar-free drinks are real. */
export const NEAR_ZERO_KCAL = 5

export interface EnergyFacts {
  /** kcal the 4/4/9 estimate misses: fibre at 2 kcal/g, polyols at 2.4 instead of 4 (erythritol 0) */
  adjust?: number
  /** alcohol (7 kcal/g) is not in the macros: no mismatch check */
  alcoholic?: boolean
  /** whether near-zero energy is suspicious (default true) */
  nearZero?: boolean
  /** protein, carbs and fat are not all stated: no mismatch check */
  macrosIncomplete?: boolean
  /** kcal and kJ contradict each other: the kcal the kJ value stands for */
  kcalFromKj?: number
}

/** Energy from the macros by the Atwater factors (4 kcal per g protein and carbohydrate, 9 per g fat), plus `adjust`. */
export function macroKcal(m: Pick<Macros, 'protein' | 'carbs' | 'fat'>, adjust = 0): number {
  return 4 * m.protein + 4 * m.carbs + 9 * m.fat + adjust
}

/*
 * The tolerance is 40 kcal or 30 % of the estimate, whichever is larger: wide enough for rounded
 * labels and fibre the label does not state, narrow enough for the errors that matter, which are
 * off by a factor (kJ as kcal: 4.2, a 15 g serving as 100 g: 6.7). The mismatch check needs all
 * three macros and skips drinks with alcohol; "impossible" and "nearZero" apply regardless.
 */
export function kcalIssue(per100: Macros, facts: EnergyFacts = {}): KcalIssue | undefined {
  const { kcal, protein, carbs, fat } = per100
  // pure fat is 900 kcal; the same 5 % slack (905 kcal, 102 g of macros) for rounded label values
  if ([kcal, protein, carbs, fat].some((v) => !Number.isFinite(v) || v < 0) || kcal > 905 || protein + carbs + fat > 102) return 'impossible'
  if (facts.kcalFromKj !== undefined) return 'energyConflict'
  if (!facts.alcoholic && !facts.macrosIncomplete && protein + carbs + fat > 0) {
    const estimate = macroKcal(per100, facts.adjust)
    if (Math.abs(kcal - estimate) > Math.max(40, 0.3 * estimate)) return 'mismatch'
  }
  if (facts.nearZero !== false && kcal < NEAR_ZERO_KCAL) return 'nearZero'
  return undefined
}
