import { Link } from 'react-router-dom'
import { ExerciseAnimation } from './ExerciseAnimation'
import { useReducedMotion } from './media'
import { useBriefPlayback } from './useBriefPlayback'
import { ANIMATION } from '../domain/animations'
import type { NextExercise } from '../domain/nextExercise'
import type { Exercise } from '../domain/types'
import { exerciseName } from '../i18n/content/exercises'
import { useT } from '../i18n'

/**
 * The crystal ball on "Heute": a glass sphere that floats at the top right edge of the plan box with the 3D clip of
 * the next exercise inside. Tapping it does what the start button does (`onStart`, which opens the check-in); with a
 * running session it leads back to /training. In vacation or sick mode (`paused`) it stays in place but does nothing,
 * like the start button. No ball without an exercise or an animation for it; without a clip the 2D animation or the
 * poster fills the sphere (ExerciseAnimation decides).
 * The clip and the float run for 5 seconds after "Heute" shows, then hold still (WCAG 2.2.2); a tab that becomes
 * visible again plays another round. Reduced motion plays nothing at all.
 * The glass is plain gradients and shadows (.crystal-ball in glass.css): inside .glass-card the backdrop filters are off.
 */
export function CrystalBall({ next, lib, paused, onStart }: { next: NextExercise | null; lib: Map<string, Exercise>; paused?: boolean; onStart: () => void }) {
  const { t } = useT()
  const reduce = useReducedMotion()
  const brief = useBriefPlayback(5000)
  const ex = next && lib.get(next.exerciseId)
  const pattern = next ? ANIMATION[next.exerciseId] : undefined
  if (!next || !ex || !pattern) return null
  const name = exerciseName(ex)
  const moving = brief && !reduce
  const glass = (
    <span className="crystal-ball-glass">
      <span className="crystal-ball-media">
        <ExerciseAnimation pattern={pattern} label={name} bare still={!moving} />
      </span>
    </span>
  )
  const common = { className: 'crystal-ball', 'data-testid': 'today.ball', 'data-motion': moving ? 'playing' : 'still' }
  if (next.sessionRunning)
    return (
      <Link to="/training" aria-label={t('today.ballResume', { name })} {...common}>
        {glass}
      </Link>
    )
  if (paused)
    return (
      <button type="button" aria-disabled="true" aria-label={t('today.ballPaused', { name })} {...common} data-paused="">
        {glass}
      </button>
    )
  return (
    <button type="button" aria-label={t('today.ballStart', { name })} onClick={onStart} {...common}>
      {glass}
    </button>
  )
}
