import { useState } from 'react'
import { ExerciseAnimation } from './ExerciseAnimation'
import { useReducedMotion } from './media'
import { ANIMATION } from '../domain/animations'
import type { NextExercise } from '../domain/nextExercise'
import type { Exercise } from '../domain/types'
import { exerciseName } from '../i18n/content/exercises'
import { useT } from '../i18n'

/**
 * The crystal ball on "Heute": a glass sphere that sits at the top right edge of the plan box with the 3D clip of
 * the next exercise inside. The clip loops for as long as "Heute" is shown; tapping the ball pauses it and a second tap
 * plays it again (a toggle button, `aria-pressed` while paused). The ball starts nothing: "Training starten" does that,
 * also in vacation or sick mode and with a running session, where the ball behaves the same.
 * Reduced motion starts paused on the still poster, and a tap plays it. A browser that declines autoplay (iOS in Low
 * Power Mode) leaves it paused too, so the next tap, a user gesture, can start it. The choice lives only as long as
 * the page: it is not stored. No ball without an exercise or an animation for it; without a clip the 2D animation or
 * the poster fills the sphere (ExerciseAnimation decides).
 * The glass is plain gradients and shadows (.crystal-ball in glass.css): inside .glass-card the backdrop filters are off.
 */
export function CrystalBall({ next, lib }: { next: NextExercise | null; lib: Map<string, Exercise> }) {
  const { t } = useT()
  const reduce = useReducedMotion()
  // null = follow the system setting (plays unless reduced motion); per exercise, so a new next exercise starts fresh
  const [choice, setChoice] = useState<{ exerciseId: string; playing: boolean } | null>(null)
  const ex = next && lib.get(next.exerciseId)
  const pattern = next ? ANIMATION[next.exerciseId] : undefined
  if (!next || !ex || !pattern) return null
  const name = exerciseName(ex)
  const playing = choice && choice.exerciseId === next.exerciseId ? choice.playing : !reduce
  const set = (p: boolean) => setChoice({ exerciseId: next.exerciseId, playing: p })
  return (
    <button
      type="button"
      className="crystal-ball"
      data-testid="today.ball"
      data-motion={playing ? 'playing' : 'paused'}
      aria-pressed={!playing}
      aria-label={t(playing ? 'today.ballPause' : 'today.ballPlay', { name })}
      onClick={() => set(!playing)}
    >
      <span className="crystal-ball-glass">
        <span className="crystal-ball-media">
          <ExerciseAnimation pattern={pattern} label={name} bare still={!playing} onBlocked={() => set(false)} />
        </span>
      </span>
    </button>
  )
}
