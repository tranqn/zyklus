import { describe, expect, it } from 'vitest'
import { nextExercise } from '../nextExercise'
import type { Mesocycle, SessionExercise, SetEntry, Profile, WorkoutSession } from '../types'

/** Mirrors TodayView.kt (activeClip, nextDayClip) of the native apps: the same cases, the same answers. */

const profile = { name: 'T' } as Profile
const slot = (id: string) => ({ key: id, slot: 'compound', exerciseId: id, sets: 3, repMin: 6, repMax: 10, restSec: 90 })
const mesoOf = (patch: Partial<Mesocycle> = {}) =>
  ({
    id: 'm1',
    number: 1,
    weeks: 4,
    completed: false,
    days: [
      { id: 'd1', name: 'A', focus: '', slots: [slot('bench'), slot('row')] },
      { id: 'd2', name: 'B', focus: '', slots: [slot('squat')] },
      { id: 'd3', name: 'C', focus: '', slots: [] },
    ],
    ...patch,
  }) as unknown as Mesocycle
const done = (n: number): WorkoutSession[] => Array.from({ length: n }, (_, i) => ({ id: `s${i}`, mesoId: 'm1', finishedAt: '2026-01-01T00:00:00Z' }) as WorkoutSession)
const set = (d: boolean) => ({ done: d }) as SetEntry
const ex = (exerciseId: string, ...sets: boolean[]) => ({ exerciseId, sets: sets.map(set) }) as unknown as SessionExercise
const activeOf = (...exercises: SessionExercise[]) => ({ id: 'a', mesoId: 'm1', exercises }) as WorkoutSession

describe('nextExercise', () => {
  it('has nothing without a plan', () => {
    expect(nextExercise({ profile: null, meso: null, sessions: [], active: null })).toBeNull()
    expect(nextExercise({ profile, meso: null, sessions: [], active: null })).toBeNull()
    expect(nextExercise({ profile: null, meso: mesoOf(), sessions: [], active: null })).toBeNull()
  })

  it('is the first slot of the next training day', () => {
    expect(nextExercise({ profile, meso: mesoOf(), sessions: [], active: null })).toEqual({ exerciseId: 'bench', sessionRunning: false })
    expect(nextExercise({ profile, meso: mesoOf(), sessions: done(1), active: null })).toEqual({ exerciseId: 'squat', sessionRunning: false })
    // three days per week: the fourth finished session starts the cycle again
    expect(nextExercise({ profile, meso: mesoOf(), sessions: done(3), active: null })?.exerciseId).toBe('bench')
  })

  it('counts only the sessions of this mesocycle', () => {
    const other = { id: 'x', mesoId: 'm0', finishedAt: '2026-01-01T00:00:00Z' } as WorkoutSession
    expect(nextExercise({ profile, meso: mesoOf(), sessions: [other, other], active: null })?.exerciseId).toBe('bench')
  })

  it('has nothing for a day without slots or a finished mesocycle', () => {
    expect(nextExercise({ profile, meso: mesoOf(), sessions: done(2), active: null })).toBeNull()
    expect(nextExercise({ profile, meso: mesoOf({ completed: true }), sessions: [], active: null })).toBeNull()
    expect(nextExercise({ profile, meso: mesoOf({ days: [] }), sessions: [], active: null })).toBeNull()
  })

  it('is the first exercise with an open set during a running session', () => {
    const active = activeOf(ex('a', true, true), ex('b', true, false), ex('c', false))
    expect(nextExercise({ profile, meso: mesoOf(), sessions: [], active })).toEqual({ exerciseId: 'b', sessionRunning: true })
  })

  it('is the last exercise once every set is done', () => {
    const active = activeOf(ex('a', true), ex('b', true, true))
    expect(nextExercise({ profile, meso: mesoOf(), sessions: [], active })).toEqual({ exerciseId: 'b', sessionRunning: true })
  })

  it('counts an exercise without sets as done, and has nothing for a session without exercises', () => {
    expect(nextExercise({ profile, meso: mesoOf(), sessions: [], active: activeOf(ex('a'), ex('b', false)) })?.exerciseId).toBe('b')
    expect(nextExercise({ profile, meso: mesoOf(), sessions: [], active: activeOf() })).toBeNull()
  })

  it('a running session wins over a finished mesocycle', () => {
    const active = activeOf(ex('a', false))
    expect(nextExercise({ profile, meso: mesoOf({ completed: true }), sessions: [], active })?.sessionRunning).toBe(true)
  })

  it('has nothing when the exercise id is not a string', () => {
    const active = activeOf({ exerciseId: 7, sets: [set(false)] } as unknown as SessionExercise)
    expect(nextExercise({ profile, meso: mesoOf(), sessions: [], active })).toBeNull()
  })
})
