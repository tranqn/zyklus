import { describe, expect, it } from 'vitest'
import { currentGroup, exerciseGroups, restAfterSet } from '../workoutFlow'
import type { SessionExercise, SetEntry } from '../types'

const set = (done: boolean, kind: SetEntry['kind'] = 'arbeit') => ({ kind, done, targetReps: 8, targetRir: 2 }) as SetEntry
const ex = (key: string, sets: SetEntry[], extra: Partial<SessionExercise> = {}) => ({ key, exerciseId: key, slot: 'compound', repMin: 6, repMax: 10, restSec: 90, sets, ...extra }) as SessionExercise

describe('restAfterSet: the rest after a set that was checked off', () => {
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
  it('superset: no rest after the first exercise of the pair while the partner still has its set', () => {
    const a = ex('a', [set(true), set(false)], { superset: 'A', restSec: 90 })
    const b = ex('b', [set(false), set(false)], { superset: 'A', restSec: 90 })
    expect(restAfterSet([a, b], a, 0)).toBe(0)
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
  it('an exercise without sets counts as done', () => {
    expect(currentGroup(exerciseGroups([ex('a', [])]))).toBeNull()
  })
})
