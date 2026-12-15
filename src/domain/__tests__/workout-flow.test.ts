import { describe, expect, it } from 'vitest'
import { currentGroup, exerciseGroups, restAfter, restAfterSet, SUPERSET_SWITCH_SEC } from '../workoutFlow'
import type { SessionExercise, SetEntry } from '../types'

const set = (done: boolean, kind: SetEntry['kind'] = 'arbeit') => ({ kind, done, targetReps: 8, targetRir: 2 }) as SetEntry
const ex = (key: string, sets: SetEntry[], extra: Partial<SessionExercise> = {}) => ({ key, exerciseId: key, slot: 'compound', repMin: 6, repMax: 10, restSec: 90, sets, ...extra }) as SessionExercise

describe('restAfterSet: the rest after a set that was checked off', () => {
  it('every checked set starts a timer (never 0 with a rest time)', () => {
    const a = ex('a', [set(true), set(false)], { superset: 'A', restSec: 90 })
    const b = ex('b', [set(false), set(false)], { superset: 'A', restSec: 90 })
    for (const [e, i] of [[a, 0], [a, 1], [b, 0], [b, 1]] as const) expect(restAfterSet([a, b], e, i)).toBeGreaterThan(0)
  })
  it('triset: switch after the first and the second exercise, full rest after the third', () => {
    const a = ex('a', [set(true)], { superset: 'T', restSec: 120 })
    const b0 = ex('b', [set(false)], { superset: 'T', restSec: 120 })
    const c0 = ex('c', [set(false)], { superset: 'T', restSec: 120 })
    expect(restAfter([a, b0, c0], a, 0).kind).toBe('switch')
    const b = { ...b0, sets: [set(true)] }
    expect(restAfter([a, b, c0], b, 0).kind).toBe('switch')
    const c = { ...c0, sets: [set(true)] }
    expect(restAfter([a, b, c], c, 0)).toEqual({ secs: 120, kind: 'rest' })
  })
  it('is the rest time of the slot', () => {
    const a = ex('a', [set(true), set(false)], { restSec: 120 })
    expect(restAfterSet([a], a, 0)).toBe(120)
    expect(restAfterSet([a], a, 1)).toBe(120)
  })
  it('is 60 s after a warm-up, whatever the slot says', () => {
    const a = ex('a', [set(true, 'aufwaermen'), set(false)], { restSec: 180 })
    expect(restAfterSet([a], a, 0)).toBe(60)
  })
  it('a test set rests like a work set', () => {
    const a = ex('a', [set(true, 'test')], { restSec: 150 })
    expect(restAfterSet([a], a, 0)).toBe(150)
  })
  it('superset: a short switch timer after the first exercise of the pair while the partner still has its set', () => {
    const a = ex('a', [set(true), set(false)], { superset: 'A', restSec: 90 })
    const b = ex('b', [set(false), set(false)], { superset: 'A', restSec: 90 })
    expect(restAfter([a, b], a, 0)).toEqual({ secs: SUPERSET_SWITCH_SEC, kind: 'switch' })
  })
  it('superset: rest after the second exercise of the pair', () => {
    const a = ex('a', [set(true), set(false)], { superset: 'A' })
    const b = ex('b', [set(true), set(false)], { superset: 'A', restSec: 75 })
    expect(restAfterSet([a, b], b, 0)).toBe(75)
  })
  it('superset: the first exercise has a set the partner has no counterpart for: rest, or the set would never get one', () => {
    const a = ex('a', [set(true), set(true), set(true)], { superset: 'A', restSec: 90 })
    const b = ex('b', [set(false), set(false)], { superset: 'A' })
    expect(restAfterSet([a, b], a, 2)).toBe(90)
  })
  it('superset: the partner already did that set (done in another order): rest', () => {
    const a = ex('a', [set(true)], { superset: 'A', restSec: 90 })
    const b = ex('b', [set(true)], { superset: 'A' })
    expect(restAfterSet([a, b], a, 0)).toBe(90)
  })
  it('superset: the partner\'s set is matched by its place among the work sets, not by the raw index', () => {
    // A has 3 warm-ups before its first work set (index 3), B has 2 (work set 1 at index 2)
    const a = ex('a', [set(true, 'aufwaermen'), set(true, 'aufwaermen'), set(true, 'aufwaermen'), set(true), set(false)], { superset: 'A', restSec: 90 })
    const b = ex('b', [set(true, 'aufwaermen'), set(true, 'aufwaermen'), set(false), set(false)], { superset: 'A' })
    expect(restAfterSet([a, b], a, 3)).toBe(SUPERSET_SWITCH_SEC) // B still has its first work set
    // B's first work set is done: A rests
    const b2 = ex('b', [set(true, 'aufwaermen'), set(true, 'aufwaermen'), set(true), set(false)], { superset: 'A' })
    expect(restAfterSet([a, b2], a, 3)).toBe(90)
  })
  it('superset: A without warm-ups, B with three whose warm-ups are done', () => {
    const a = ex('a', [set(true), set(false)], { superset: 'A', restSec: 80 })
    const b = ex('b', [set(true, 'aufwaermen'), set(true, 'aufwaermen'), set(true, 'aufwaermen'), set(false), set(false)], { superset: 'A' })
    // raw index 0 of B is a done warm-up, but A's first work set pairs with B's first WORK set, which is open
    expect(restAfterSet([a, b], a, 0)).toBe(SUPERSET_SWITCH_SEC)
  })
  it('superset: a shorter partner leaves the extra sets with a rest, a longer one does not matter', () => {
    const a = ex('a', [set(true), set(true), set(true)], { superset: 'A', restSec: 60 })
    const shorter = ex('b', [set(false), set(false)], { superset: 'A' })
    expect(restAfterSet([a, shorter], a, 1)).toBe(SUPERSET_SWITCH_SEC)
    expect(restAfterSet([a, shorter], a, 2)).toBe(60)
    const longer = ex('b', [set(false), set(false), set(false), set(false)], { superset: 'A' })
    expect(restAfterSet([a, longer], a, 2)).toBe(SUPERSET_SWITCH_SEC)
  })
  it('no rest without a rest time', () => {
    const a = ex('a', [set(true)], { restSec: 0 })
    expect(restAfterSet([a], a, 0)).toBe(0)
  })
})

describe('focus mode groups', () => {
  const a = ex('a', [set(true)])
  const b1 = ex('b1', [set(true), set(false)], { superset: 'B' })
  const b2 = ex('b2', [set(false)], { superset: 'B' })
  const c = ex('c', [set(false)])
  it('a superset is one group, every other exercise its own, in session order', () => {
    expect(exerciseGroups([a, b1, b2, c]).map((g) => g.map((e) => e.key))).toEqual([['a'], ['b1', 'b2'], ['c']])
  })
  it('the current group is the first with an unfinished set', () => {
    const groups = exerciseGroups([a, b1, b2, c])
    expect(currentGroup(groups)).toBe(1)
  })
  it('advances when the group is done and ends with null', () => {
    const done = exerciseGroups([ex('a', [set(true)]), ex('c', [set(true), set(true)])])
    expect(currentGroup(done)).toBeNull()
    const next = exerciseGroups([ex('a', [set(true)]), ex('c', [set(false)])])
    expect(currentGroup(next)).toBe(1)
  })
  it('only neighbouring exercises with the same tag form a superset group', () => {
    const x1 = ex('x1', [set(false)], { superset: 'X' })
    const y = ex('y', [set(false)])
    const x2 = ex('x2', [set(false)], { superset: 'X' })
    const x3 = ex('x3', [set(false)], { superset: 'X' })
    expect(exerciseGroups([x1, y, x2, x3]).map((g) => g.map((e) => e.key))).toEqual([['x1'], ['y'], ['x2', 'x3']])
  })
  it('an exercise without sets counts as done', () => {
    expect(currentGroup(exerciseGroups([ex('a', [])]))).toBeNull()
  })
})
