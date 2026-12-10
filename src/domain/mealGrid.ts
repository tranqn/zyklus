/**
 * Layout of the diary's meals in a 2-column grid, in the fixed order of the meals (never reordered):
 * an open meal takes a full row; consecutive closed meals pair up two per row; a closed meal left without a
 * closed partner (before the next open meal, or at the end) takes the full row as a compact wide tile.
 * Returns the columns (1 or 2) each meal spans, so that no cell stays empty.
 */
export function mealSpans(open: boolean[]): (1 | 2)[] {
  const spans: (1 | 2)[] = []
  let run = 0 // closed meals waiting for a partner in the current row
  open.forEach((isOpen) => {
    if (isOpen) {
      if (run === 1) spans[spans.length - 1] = 2
      run = 0
      spans.push(2)
    } else {
      run = run === 1 ? 0 : 1
      spans.push(1)
    }
  })
  if (run === 1) spans[spans.length - 1] = 2
  return spans
}
