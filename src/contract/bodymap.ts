import { BACK, BODYMAP_LAYOUT, FRONT, MIRROR, SILHOUETTE, type Part } from '../domain/bodymap'

/** bodymap.json: the geometry of src/domain/bodymap.ts with one tappable region per muscle and view. */
export function bodymapFile() {
  const regions = (view: 'front' | 'back', parts: Partial<Record<string, Part>>) =>
    Object.entries(parts).map(([id, p]) => ({ id, view, centre: p?.centre ?? [], side: p?.side ?? [] }))
  return {
    note: 'Front and back figure, each in a 100 × 214 box, placed at views.<view>.x inside viewBox. "side" paths are drawn as given and again mirrored with "mirror" (around x = 50); "centre" paths once. Draw the silhouette and head first, then the regions in this order, then absLines (not tappable) and the captions. A region id is a muscle id: selecting one selects it in both views (shoulders and forearms appear in both).',
    ...BODYMAP_LAYOUT,
    mirror: MIRROR,
    silhouette: { centre: SILHOUETTE.centre ?? [], side: SILHOUETTE.side ?? [] },
    regions: [...regions('front', FRONT), ...regions('back', BACK)],
  }
}
