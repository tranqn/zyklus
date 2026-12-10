import type { SessionExercise } from './types'

/**
 * The rest (seconds) that starts after a set was checked off; 0 = none. Every checked set rests for the slot's rest time,
 * 60 s after a warm-up. Superset: the first exercise of a pair does not rest while its partner still has the set that
 * belongs to it (the pair rests after the second exercise). That set is matched by its place among the work sets (warm-ups
 * do not count: one exercise may have more of them than the other). Without a counterpart, or when the partner did it
 * already, the set rests like any other, so no set goes without a rest.
 */
export function restAfterSet(exercises: SessionExercise[], se: SessionExercise, idx: number): number {
  if (se.sets[idx]?.kind === 'aufwaermen') return 60
  const rest = se.restSec > 0 ? se.restSec : 0
  if (!se.superset) return rest
  const partner = exercises.find((e) => e.superset === se.superset && e.key !== se.key)
  if (!partner) return rest
  const workPlace = se.sets.slice(0, idx).filter((x) => x.kind !== 'aufwaermen').length
  const counterpart = partner.sets.filter((x) => x.kind !== 'aufwaermen')[workPlace]
  const partnerComesAfter = exercises.indexOf(partner) > exercises.indexOf(se)
  return partnerComesAfter && counterpart !== undefined && !counterpart.done ? 0 : rest
}

/**
 * Focus mode: neighbouring exercises with the same superset tag form a group (a pair, or more), every other exercise is its
 * own group, in session order.
 */
export function exerciseGroups(exercises: SessionExercise[]): SessionExercise[][] {
  const groups: SessionExercise[][] = []
  for (const e of exercises) {
    const last = groups[groups.length - 1]
    if (e.superset && last && last[0].superset === e.superset) last.push(e)
    else groups.push([e])
  }
  return groups
}

/** Index of the first group with an unfinished set (the one to show in focus mode), or null when everything is done. */
export function currentGroup(groups: SessionExercise[][]): number | null {
  const i = groups.findIndex((g) => g.some((e) => e.sets.some((x) => !x.done)))
  return i === -1 ? null : i
}
