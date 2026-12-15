import type { SessionExercise } from './types'

/** Short timer between the exercises of a superset (moving to the next station). */
export const SUPERSET_SWITCH_SEC = 20

export type RestKind = 'rest' | 'switch'

/**
 * The timer that starts after a set was checked off. Every checked set starts one: the slot's rest time, 60 s after a
 * warm-up. Superset (same tag, two or more exercises): while a later exercise of the group still has the set that belongs
 * to this one, a short switch timer ({@link SUPERSET_SWITCH_SEC}) runs instead; the group rests fully after its last
 * exercise. That set is matched by its place among the work sets (warm-ups do not count: one exercise may have more of
 * them than the other). Without a counterpart, or when it is done already, the set rests fully.
 * `exercises` are the exercises shown in the session, in order.
 */
export function restAfter(exercises: SessionExercise[], se: SessionExercise, idx: number): { secs: number; kind: RestKind } {
  if (se.sets[idx]?.kind === 'aufwaermen') return { secs: 60, kind: 'rest' }
  const rest = { secs: se.restSec > 0 ? se.restSec : 0, kind: 'rest' as const }
  if (!se.superset) return rest
  const at = exercises.indexOf(se)
  const next = exercises.find((e, i) => i > at && e.superset === se.superset)
  if (!next) return rest
  const workPlace = se.sets.slice(0, idx).filter((x) => x.kind !== 'aufwaermen').length
  const counterpart = next.sets.filter((x) => x.kind !== 'aufwaermen')[workPlace]
  return counterpart !== undefined && !counterpart.done ? { secs: SUPERSET_SWITCH_SEC, kind: 'switch' } : rest
}

/** Seconds of {@link restAfter}. */
export function restAfterSet(exercises: SessionExercise[], se: SessionExercise, idx: number): number {
  return restAfter(exercises, se, idx).secs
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
