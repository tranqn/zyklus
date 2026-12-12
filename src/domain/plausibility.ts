import type { Macros } from './types'

/**
 * Do the energy and the macros of 100 g fit together? Open Food Facts values are typed in by hand
 * from a label, so a product can come with kJ in the kcal field, values per serving in the
 * per-100-g fields, or simply the wrong numbers. The answer is a hint for the person, never a
 * silent correction: the 4/4/9 estimate does not know fibre (2 kcal/g), alcohol (7 kcal/g) or
 * polyols (0 to 2.4 kcal/g), so replacing a label value with it would break correct products.
 */
export type KcalIssue = 'impossible' | 'mismatch' | 'nearZero'

/** Below this many kcal per 100 g only water, tea, black coffee and sugar-free drinks are real. */
export const NEAR_ZERO_KCAL = 5

/** Energy from the macros by the Atwater factors: 4 kcal per g protein and carbohydrate, 9 per g fat. */
export function macroKcal(m: Pick<Macros, 'protein' | 'carbs' | 'fat'>): number {
  return 4 * m.protein + 4 * m.carbs + 9 * m.fat
}

/*
 * The tolerance is 40 kcal or 30 % of the estimate, whichever is larger: wide enough for fibre-rich
 * seeds and cocoa (chia seeds carry about 70 kcal from fibre), narrow enough for the errors that
 * matter, which are off by a factor (kJ as kcal: 4.2, a 15 g serving as 100 g: 6.7).
 */
export function kcalIssue(per100: Macros): KcalIssue | undefined {
  const { kcal, protein, carbs, fat } = per100
  const values = [kcal, protein, carbs, fat]
  // pure fat is 900 kcal; 2 g slack for rounded label values
  if (values.some((v) => !Number.isFinite(v) || v < 0) || kcal > 900 || protein + carbs + fat > 102) return 'impossible'
  const estimate = macroKcal(per100)
  if (Math.abs(kcal - estimate) > Math.max(40, 0.3 * estimate)) return 'mismatch'
  if (kcal < NEAR_ZERO_KCAL) return 'nearZero'
  return undefined
}
