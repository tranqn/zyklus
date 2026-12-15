/**
 * Colour theme ("Farbwelt"), chosen in the settings next to light/dark. Stored on the device like the light/dark choice;
 * Aurora is the default and has no data-palette attribute. The colours live in styles/palettes.css.
 */
export const PALETTES = ['aurora', 'spielplatz', 'glut', 'rubin'] as const
export type Palette = (typeof PALETTES)[number]

const KEY = 'zyklus-palette'

/** Background colour per palette and mode, for the browser bar (meta theme-color). */
export const BAR_COLOR: Record<Palette, { light: string; dark: string }> = {
  aurora: { light: '#edf6f5', dark: '#070b15' },
  spielplatz: { light: '#f6f9f3', dark: '#111814' },
  glut: { light: '#fff6ea', dark: '#140b04' },
  rubin: { light: '#faf4ea', dark: '#0e0607' },
}

/** Swatches for the picker: background, accent, second colour. */
export const SWATCH: Record<Palette, [string, string, string]> = {
  aurora: ['#9fe9d1', '#6544f0', '#92d5f2'],
  spielplatz: ['#1b7f42', '#3d8bff', '#ffb420'],
  glut: ['#ffd27a', '#e4700c', '#b93c0b'],
  rubin: ['#e8bb4f', '#a3112b', '#22100f'],
}

const isPalette = (v: unknown): v is Palette => typeof v === 'string' && (PALETTES as readonly string[]).includes(v)

export function storedPalette(): Palette {
  try {
    const v = localStorage.getItem(KEY)
    return isPalette(v) ? v : 'aurora'
  } catch {
    return 'aurora'
  }
}

export function applyPalette(p: Palette, persist = true): void {
  if (p === 'aurora') document.documentElement.removeAttribute('data-palette')
  else document.documentElement.setAttribute('data-palette', p)
  if (!persist) return
  try {
    localStorage.setItem(KEY, p)
  } catch {
    /* storage blocked: the choice lasts for this visit */
  }
}

/** Current palette as shown (from the attribute). */
export function currentPalette(): Palette {
  const v = document.documentElement.getAttribute('data-palette')
  return isPalette(v) ? v : 'aurora'
}
