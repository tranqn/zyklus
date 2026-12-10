import type { SessionExercise } from './types'

/**
 * The rest (seconds) that starts after a set was checked off; 0 = none. Every checked set rests for the slot's rest time,
 * 60 s after a warm-up. Superset: the first exercise of a pair does not rest while its partner still has the set that
 * belongs to it (the pair rests after the second exercise); without a counterpart, or when the partner did it already,
 * it rests like any other, so no set goes without a rest.
 */
export function restAfterSet(exercises: SessionExercise[], se: SessionExercise, idx: number): number {
  if (se.sets[idx]?.kind === 'aufwaermen') return 60
  const rest = se.restSec > 0 ? se.restSec : 0
  if (!se.superset) return rest
  const partner = exercises.find((e) => e.superset === se.superset && e.key !== se.key)
  if (!partner) return rest
  const partnerComesAfter = exercises.indexOf(partner) > exercises.indexOf(se)
  const partnerPending = partner.sets[idx] !== undefined && !partner.sets[idx].done
  return partnerComesAfter && partnerPending ? 0 : rest
}

/** Focus mode: consecutive exercises of one superset form a group, every other exercise is its own, in session order. */
export function exerciseGroups(exercises: SessionExercise[]): SessionExercise[][] {
  const groups: SessionExercise[][] = []
  const bySuperset = new Map<string, SessionExercise[]>()
  for (const e of exercises) {
    if (e.superset) {
      const g = bySuperset.get(e.superset)
      if (g) {
        g.push(e)
        continue
      }
      const fresh = [e]
      bySuperset.set(e.superset, fresh)
      groups.push(fresh)
    } else groups.push([e])
  }
  return groups
}

/** Index of the first group with an unfinished set (the one to show in focus mode), or null when everything is done. */
export function currentGroup(groups: SessionExercise[][]): number | null {
  const i = groups.findIndex((g) => g.some((e) => e.sets.some((x) => !x.done)))
  return i === -1 ? null : i
}
