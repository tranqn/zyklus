import { Link } from 'react-router-dom'
import { ExerciseAnimation } from './ExerciseAnimation'
import { ANIMATION } from '../domain/animations'
import type { NextExercise } from '../domain/nextExercise'
import type { Exercise } from '../domain/types'
import { exerciseName } from '../i18n/content/exercises'
import { useT } from '../i18n'

/**
 * The crystal ball on "Heute": a glass sphere that floats at the top right edge of the plan box with the 3D clip of
 * the next exercise inside. Tapping it does what the start button does (`onStart`, which opens the check-in); with a
 * running session it leads back to /training. No ball without an exercise or an animation for it; without a clip the
 * 2D animation or the poster fills the sphere (ExerciseAnimation decides).
 * The glass is plain gradients and shadows (.crystal-ball in glass.css): inside .glass-card the backdrop filters are off.
 */
export function CrystalBall({ next, lib, onStart }: { next: NextExercise | null; lib: Map<string, Exercise>; onStart: () => void }) {
  const { t } = useT()
  const ex = next && lib.get(next.exerciseId)
  const pattern = next ? ANIMATION[next.exerciseId] : undefined
  if (!next || !ex || !pattern) return null
  const name = exerciseName(ex)
  const label = t(next.sessionRunning ? 'today.ballResume' : 'today.ballStart', { name })
  const glass = (
    <span className="crystal-ball-glass">
      <span className="crystal-ball-media">
        <ExerciseAnimation pattern={pattern} label={name} bare />
      </span>
    </span>
  )
  return next.sessionRunning ? (
    <Link to="/training" className="crystal-ball" aria-label={label} data-testid="today.ball">
      {glass}
    </Link>
  ) : (
    <button type="button" className="crystal-ball" aria-label={label} onClick={onStart} data-testid="today.ball">
      {glass}
    </button>
  )
}
