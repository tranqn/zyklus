import type { Mesocycle, Profile, WorkoutSession } from './types'
import { cyclePosition } from './progression'

/**
 * The exercise the crystal ball on "Heute" shows. Mirrors TodayView.kt of the native apps (activeClip, nextDayClip):
 * - a running session: the first exercise with a set that is not done, else the last exercise;
 * - no session: the first slot of the next training day (meso.days[cyclePosition().dayIndex]);
 * - no plan, a finished mesocycle, a day without slots or a session without exercises: nothing.
 */
export interface NextExercise {
  exerciseId: string
  sessionRunning: boolean
}

export function nextExercise(state: { profile?: Profile | null; meso?: Mesocycle | null; sessions: WorkoutSession[]; active?: WorkoutSession | null }): NextExercise | null {
  const { profile, meso, sessions, active } = state
  if (!profile || !meso) return null
  if (active) {
    const exercises = active.exercises ?? []
    const open = exercises.find((e) => (e.sets ?? []).some((s) => !s.done))
    const id = (open ?? exercises[exercises.length - 1])?.exerciseId
    return typeof id === 'string' ? { exerciseId: id, sessionRunning: true } : null
  }
  if (meso.completed) return null
  const id = meso.days[cyclePosition(meso, sessions).dayIndex]?.slots?.[0]?.exerciseId
  return typeof id === 'string' ? { exerciseId: id, sessionRunning: false } : null
}
