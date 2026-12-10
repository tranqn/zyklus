import type { Exercise, PlanDay } from '../domain/types'
import { exerciseName } from '../i18n/content/exercises'
import { useT } from '../i18n'
import { ExerciseIcon } from './ExerciseIcon'
import { ANIMATION } from '../domain/animations'
import { abbreviation } from '../domain/abbreviation'

/**
 * The one line of a closed plan box: the first two exercise names and "+n" for the rest. Only the names truncate, the
 * count never shrinks. One name per slot (a deleted exercise keeps its place under a fallback name), so the line
 * agrees with the meta line and the open list. Used by "Heute" and by the day cards of the plan.
 */
export function SlotSummary({ day, lib }: { day: PlanDay; lib: Map<string, Exercise> }) {
  const { t } = useT()
  const names = day.slots.map((sl) => {
    const ex = lib.get(sl.exerciseId)
    return ex ? exerciseName(ex) : t('plan.unknownExercise')
  })
  return (
    <p className="flex min-w-0 flex-1 text-[0.85rem]">
      <span className="min-w-0 truncate">{names.slice(0, 2).join(', ')}</span>
      {names.length > 2 && <span className="shrink-0 whitespace-pre"> {t('today.more', { n: names.length - 2 })}</span>}
    </p>
  )
}

/** One small box per slot, in slot order: the icon of the exercise, named for screen readers (and as a tooltip). */
export function SlotIcons({ day, lib }: { day: PlanDay; lib: Map<string, Exercise> }) {
  const { t } = useT()
  return (
    <div className="flex flex-wrap gap-1.5" data-testid="plan.day.icons">
      {day.slots.map((sl) => {
        const ex = lib.get(sl.exerciseId)
        const name = ex ? exerciseName(ex) : t('plan.unknownExercise')
        return (
          <span key={sl.key} role="img" aria-label={name} title={name} className="grid size-9 place-items-center rounded-[10px] text-foreground" style={{ background: 'var(--surface-2)', boxShadow: 'inset 0 0 0 1px var(--line)' }}>
            {ANIMATION[sl.exerciseId] ? (
              <ExerciseIcon exerciseId={sl.exerciseId} size={22} />
            ) : (
              // custom exercise or none with a pattern: a short visible name instead of a generic icon
              <span aria-hidden="true" data-abbr="" className="text-[0.72rem] font-extrabold leading-none tracking-tight">
                {abbreviation(name)}
              </span>
            )}
          </span>
        )
      })}
    </div>
  )
}
